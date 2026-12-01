import {expect,it} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/CnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningActionDraft,createCnPlanningSwitchDraft,createCurrentCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const template=data('cnPlanningSupportedFreeInput'),attributes=data('cnPlanningLoadoutCatalog'),effects=data('cnPlanningLoadoutEffects');
const han=101003,xiaoyu=101010,miti=108003,aeniss=112002,planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const sources=new Map([han,xiaoyu,miti,aeniss].map(id=>[id,data(`generated/cn-character-sources/cnCharacterSource_${id}`)]));
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,
  maxHp:100000000,targetToughness:100000};
const equip=(soulessenceId,soulessenceGrade=0)=>({...base,nativeLoadout:1,soulessenceId,soulessenceGrade,
  soulessenceLevel:50,soulessenceRank:2});
const skill=(id,actor,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:actor,skillId:actor*100+slot,startMs,
  ...(slot===10?{chargeDurationMs:0}:{})});
const swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
const run=(options,{bossScope=true,effectCatalog=effects,attributeCatalog=attributes}={})=>createCnPlanningWorkerRuntime({loadTemplate:()=>template,
  loadCharacterSource:id=>sources.get(id),loadLoadout:()=>({...attributeCatalog,effects:effectCatalog})})({
  kind:'cn-planning',resultMode:'full',bossScope,options:{planning,observationMs:36000,...options}});
const positive=(r)=>{expect(r.ok,r.error).toBe(true);expect(r.report.pendingDamageActions).toEqual([]);return r.report;};

it('settles Starseed from the real hero AfterSkill while missing Pet routes have no recipients',async()=>{
  const options={teamSlots:[{characterId:han}],baseline:equip(10198,4),
    actions:[skill('E',han,12,0),skill('H',han,10,2000),skill('A',han,1,3060)]};
  const actual=positive(await run(options)),zero=structuredClone(effects);
  for(const p of zero.gradeSkills.filter(p=>p.skillEntryId===1900760))
    for(const row of p.overrides.filter(row=>row.elementId===19007602))row.valueParam=row.valueParam.replace(/^1#[^|]*/,'1#0');
  const neutral=positive(await run(options,{effectCatalog:zero}));
  const stop=actual.mainSkillLifecycles.find(l=>l.actionId==='E'),
    grant=actual.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_APPLIED'&&e.sourceIdentity.elementConfigId===19007602),
    receipt=actual.effects.equipment.find(e=>e.skillEntryId===1900760&&e.actionId==='E'&&e.passed);
  expect(grant).toMatchObject({timeMs:stop.stoppedAtMs,targetId:`actor-${han}`,
    sourceIdentity:{nativeAfterSkillEffectsEventId:receipt.nativeAfterSkillEffectsEventId}});
  expect(actual.effects.loadoutLifecycle.filter(e=>e.sourceIdentity.elementConfigId===19007602)
    .every(e=>e.targetId===`actor-${han}`)).toBe(true);
  expect(actual.effects.layers.some(e=>e.elementId===19007606)).toBe(false);
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(neutral.totals.enemyHpDamage);
  expect(actual.totals.enemyToughnessDamage).toBe(neutral.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(neutral.totals.selfEnergyChange);
  expect(actual.cultivationAttributes[0].loadout.resolvedEffects[0].scopeNotice).toContain('奇波分支不触发');
});

it('allows dormant soul effects in the fixed scene and leaves generic support unchanged',async()=>{
  const baseline=equip(10095,4),baselinesByCharacter={[han]:baseline,[xiaoyu]:equip(10197,4),[miti]:equip(10217,4)};
  const options={teamSlots:[han,xiaoyu,miti].map(characterId=>({characterId})),initialActorId:`actor-${han}`,baseline,baselinesByCharacter,
    actions:[skill('Han-E',han,12,0),swap('to-Yu',han,xiaoyu,6000),skill('Yu-E',xiaoyu,12,9000),
      swap('to-Miti',xiaoyu,miti,16000),skill('Miti-E',miti,12,18500)]};
  const report=positive(await run(options)),reasons=new Map([[10095,'弹反'],[10197,'未出战奇波'],[10217,'Boss 不攻击']]);
  for(const actor of report.cultivationAttributes){
    const id=actor.loadout.soulessence.item.id,activation=actor.loadout.resolvedEffects.find(e=>e.soulessenceId===id);
    expect(actor.loadout.complete).toBe(true);
    expect(activation.scopeNotice).toContain(reasons.get(id));
    expect(activation.profile.automaticSupported).toBe(false);
    expect(activation.profile.controlledAutomaticSupported).toBe(false);
    expect(report.effects.loadoutLifecycle.some(e=>e.sourceIdentity?.skillEntryId===activation.skillEntryId)).toBe(false);
    expect(report.effects.equipment.some(e=>e.skillEntryId===activation.skillEntryId&&e.passed)).toBe(false);
  }
  const outside=await run(options,{bossScope:false});
  expect(outside.ok).toBe(false);
  expect(outside.error).toContain('尚未接入');
},90000);

it('keeps legal level-eleven Wall and Vitality stats and actual healing without inventing a hit',async()=>{
  const gear=(ids,extra={})=>({...base,nativeLoadout:1,nativeEquipment:ids.map(id=>({id,level:0,quality:0,grade:6})),...extra});
  const wall=gear([1465911,1465011,1466311]),vitality=gear([1468311,1463311,1460211],{actorInitialHpPercent:10}),
    options={teamSlots:[han,aeniss].map(characterId=>({characterId})),initialActorId:`actor-${han}`,baseline:wall,
      baselinesByCharacter:{[han]:wall,[aeniss]:vitality},actions:[skill('Han-E',han,12,0),swap('to-Aeniss',han,aeniss,6000),
        skill('Aeniss-E',aeniss,12,9000)]};
  const report=positive(await run(options)),zero=structuredClone(attributes);
  for(const row of zero.tables.skill_entry.filter(r=>r.skillLv===11&&[1003,1005].includes(r.skillEntryId)))
    row.mainAttr=row.mainAttr.replace(/#\d+$/,'#0');
  const neutral=positive(await run(options,{attributeCatalog:zero})),stat=(r,hero,id)=>
    r.cultivationAttributes.find(a=>a.actorId===`actor-${hero}`).attributes.find(a=>a.id===id).effectiveValue;
  const activations=[];
  for(const [hero,entry]of [[han,1003],[aeniss,1005]]){
    const {loadout}=report.cultivationAttributes.find(a=>a.actorId===`actor-${hero}`);
    expect(loadout.complete).toBe(true);
    const activation=loadout.resolvedEffects.find(e=>e.skillEntryId===entry);
    expect(activation).toMatchObject({level:11,profile:{supported:true,automaticSupported:false,controlledAutomaticSupported:false}});
    expect(activation.scopeNotice).toContain('Boss 不攻击');
    expect(report.effects.equipment.some(e=>e.skillEntryId===entry&&e.passed)).toBe(false);
    expect(report.effects.loadoutLifecycle.some(e=>e.sourceIdentity?.skillEntryId===entry)).toBe(false);
    activations.push({actorId:`actor-${hero}`,entry,level:activation.level,scopeNotice:activation.scopeNotice});
  }
  const amounts={defense:stat(report,han,3)-stat(neutral,han,3),hp:stat(report,aeniss,5)-stat(neutral,aeniss,5)};
  expect(amounts.defense).toBeGreaterThan(0);expect(amounts.hp).toBeGreaterThan(0);
  expect(report.effects.layers.some(e=>[199999153,199999162,199999163].includes(e.elementId))).toBe(false);
  const healing=report.effects.actorHealing.find(e=>e.appliedHealing>0);
  expect(healing?.beforeHp).toBeLessThan(stat(report,aeniss,5)*0.2);
  const activeOther=report.effects.loadoutLifecycle.find(e=>e.sourceIdentity?.skillEntryId===1015&&e.type==='EFFECT_APPLIED');
  expect(activeOther).toMatchObject({targetId:`actor-${aeniss}`,appliedToCalculators:true});
  expect(report.totals.enemyHpDamage).toBeGreaterThan(0);
  const outside=await run(options,{bossScope:false});
  expect(outside.ok).toBe(false);expect(outside.error).toContain('壁立的触发效果尚未接入');
  if(process.env.PROMILIA_CAPTURE_NO_INCOMING_GEAR==='1')writeFileSync('work/cn-team-switch/team-no-incoming-gear-core-proof.json',
    JSON.stringify({activations,amounts,healing,activeOther,outside:outside.error,totals:report.totals},null,2)+'\n');
},90000);
