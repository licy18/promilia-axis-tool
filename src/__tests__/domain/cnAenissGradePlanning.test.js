import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:4,firstPassiveStartup:1,initialEnergy:100};
const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:112002,skillId,startMs});
const simulate=raw=>{const input=applyCnBossReleaseScope(raw);return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));};
const neutral=()=>{const raw=structuredClone(source);for(const row of [...raw.objects,...raw.gradeSource.objects])
 if(row.data.fields.elementConfigId===112002411){row.data.fields.formulaParams.fields.formulaParamValues[0]=0;row.data.fields.functionParams[0]=0;}return raw;};
const heals=report=>report.effects.actorHealing.filter(row=>row.elementId===112002099);

it('executes the real E AllHero immediate snapshot heal at full health and retains the source tag restriction',()=>{
 const actions=[action('aeniss-E',11200212,0),action('aeniss-A',11200201,5000)];
 const run=raw=>simulate(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:112002}],baseline,actions},raw));
 const actual=run(source),control=run(neutral());
 writeFileSync('work/cn-team-switch/aeniss-causal-proof.json',JSON.stringify({actual,neutral:control},null,2)+'\n');
 expect(parseCnHeadlessReport(actual)).toBe(actual);expect(actual.pendingDamageActions).toEqual([]);
 expect(heals(actual)).toHaveLength(1);expect(heals(actual)[0]).toMatchObject({actorId:'actor-112002',sourceActorId:'actor-112002',
  timeMs:0,appliedHealing:0,healingSnapshotPolicy:'source-immediate-own-execution-reference',levelBinding:{skillId:11200212,effectiveLevel:3}});
 expect(heals(actual)[0].generated).toBeGreaterThan(0);expect(heals(actual)[0].overHeal).toBe(heals(actual)[0].generated);
 const trigger=actual.effects.layers.find(row=>row.kind==='native-owner-event-trigger'&&row.elementId===112002410&&row.passed);
 expect(trigger).toMatchObject({timeMs:0,eventType:44});
 const changes=actual.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===112002411);
 expect(changes).toEqual([expect.objectContaining({timeMs:0,targetEntityId:'actor-112002',valueRaw:1000})]);
 // Source 411 only accepts damage tag 301. This ordinary E/A plus the
 // actual 951 light follow-up do not carry it, so these outputs stay equal.
 expect(actual.totals.enemyHpDamage).toBe(control.totals.enemyHpDamage);
 expect(actual.totals.enemyToughnessDamage).toBe(control.totals.enemyToughnessDamage);expect(actual.totals.selfEnergyChange).toBe(control.totals.selfEnergyChange);
 expect(actual.unhandled.gradeElements).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
},60000);

it('applies the actual source-tagged increase to a teammate sequence after healing and switching',()=>{
 const actions=[action('E-heal',11200212,0),createCnPlanningSwitchDraft({catalog,id:'to-pepe',actorCharacterId:112002,targetCharacterId:101008,startMs:5000}),
 ];
 const make=raw=>createCnTeamPlanningInput({planning,teamSlots:[{characterId:112002},{characterId:101008}],baseline,
  baselinesByCharacter:{112002:baseline,101008:{...baseline,grade:0}},actions},[raw,pepe]);
 for(const [i,skillId]of [10100810].entries()){
  const input=applyCnBossReleaseScope(make(source)),preview=createCanonicalHeadlessCombatCore({gameData:input.gameData}).previewTimeline(input).report;
  const startMs=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report:preview,current:true}),
   skillId,cooldownReadiness:preview.cooldownReadiness});
  actions.push(createCnPlanningActionDraft({catalog,id:`pepe-${i}`,characterId:101008,skillId,startMs}));
 }
 const run=raw=>simulate(make(raw));
 const actual=run(source),control=run(neutral());
 writeFileSync('work/cn-team-switch/aeniss-tagged-damage-proof.json',JSON.stringify({actual,neutral:control},null,2)+'\n');
 expect(actual.pendingDamageActions).toEqual([]);expect(actual.totals.enemyHpDamage).toBeGreaterThan(control.totals.enemyHpDamage);
 const tagged=new Set(actual.effects.sourceDamageEvents.filter(row=>row.tags?.includes(301)).map(row=>row.hitKey));
 const neutralHp=new Map(control.deltas.filter(row=>row.trackKey==='enemyHpDamage').map(row=>[row.hitKey,row.delta]));
 const changed=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.delta!==neutralHp.get(row.hitKey));
 expect(changed.length).toBeGreaterThan(0);expect(changed.every(row=>tagged.has(row.hitKey))).toBe(true);
 expect(actual.totals.enemyToughnessDamage).toBe(control.totals.enemyToughnessDamage);expect(actual.totals.selfEnergyChange).toBe(control.totals.selfEnergyChange);
},60000);

it('heals actual team members from the caster HP and keeps the acquired property through a switch on both recipients',()=>{
 const actions=[action('aeniss-E',11200212,0),createCnPlanningSwitchDraft({catalog,id:'to-pepe',actorCharacterId:112002,targetCharacterId:101008,startMs:6000})];
 const raw=createCnTeamPlanningInput({planning,teamSlots:[{characterId:112002},{characterId:101008}],baseline,
  baselinesByCharacter:{112002:baseline,101008:{...baseline,grade:0,firstPassiveStartup:0,characterLevel:1,talentRank:1,talentRunes:[]}},actions},[source,pepe]);
 const actual=simulate(raw);writeFileSync('work/cn-team-switch/aeniss-team-heal-proof.json',JSON.stringify(actual,null,2)+'\n');
 expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'to-pepe',accepted:true}));
 expect(heals(actual).map(row=>row.actorId)).toEqual(['actor-112002','actor-101008']);
 expect(heals(actual).every(row=>row.sourceActorId==='actor-112002'&&row.appliedHealing===0)).toBe(true);
 expect(new Set(heals(actual).map(row=>row.generated)).size).toBe(1);expect(heals(actual)[0].maxHp).not.toBe(heals(actual)[1].maxHp);
 const changes=actual.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===112002411);
 expect(changes.map(row=>row.targetEntityId)).toEqual(['actor-112002','actor-101008']);expect(changes.every(row=>row.actorId==='actor-112002')).toBe(true);
 expect(actual.effects.layers.some(row=>row.kind==='native-element-expiry'&&row.elementId===112002411&&row.timeMs>=24000)).toBe(true);
 expect(actual.pendingDamageActions).toEqual([]);
},60000);
