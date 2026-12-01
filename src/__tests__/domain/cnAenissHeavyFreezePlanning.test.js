import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import maple from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100,maxHp:1000000};
const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:112002,skillId,startMs});
const opts=actions=>({planning,teamSlots:[{characterId:112002}],baseline,actions});
const simulate=input=>{const value=applyCnBossReleaseScope(input);return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:value.gameData}).simulate(value));};
const neutral=()=>{const raw=structuredClone(source),f=raw.objects.find(object=>object.data.fields.elementConfigId===112002095).data.fields;
  f.freezeTarget=false;f.freezeBullet=false;return raw;};
const freeze=report=>report.effects.freeze.filter(row=>row.elementId===112002095);

it('executes the actual public heavy on its Boss and three creator bullets while keeping the inactive interpolation provenance',()=>{
  const actions=[action('aeniss-H',11200210,0)],actual=simulate(createCnCharacterPlanningInput(opts(actions),source)),
    control=simulate(createCnCharacterPlanningInput(opts(actions),neutral()));
  writeFileSync('work/cn-team-switch/aeniss-heavy-freeze-proof.json',JSON.stringify({actions,actual,neutral:control},null,2)+'\n');
  expect(parseCnHeadlessReport(actual)).toBe(actual);expect(actual.pendingDamageActions).toEqual([]);
  expect(freeze(actual)).toHaveLength(6);expect(freeze(actual).filter(row=>row.kind==='enemy')).toHaveLength(3);
  expect(freeze(actual).filter(row=>row.kind==='bullet')).toHaveLength(3);
  expect(freeze(actual).every(row=>row.accepted&&row.remaining===2&&row.configuredInterpolateFrameCount===2&&row.interpolateFrameCount===-1)).toBe(true);
  expect(freeze(actual).every(row=>row.kind==='enemy'?row.id==='target'&&row.ignoreGlobalScale===true:
    row.id===row.creatorEntityId&&row.id!==row.attackerEntityId&&row.ignoreGlobalScale===false)).toBe(true);
  expect(actual.unhandled.targetEffects.some(row=>row.sourceKey?.includes('ast_112002095.asset'))).toBe(false);
  expect(actual.totals).toEqual(control.totals);expect(actual.mainSkillLifecycles).toEqual(control.mainSkillLifecycles);
  expect(actual.wholeCharacterAccepted).toBe(false);
},120000);

it('uses the actual controller when a previously launched heavy projectile hits during a switch',()=>{
  const root=[action('aeniss-H',11200210,0)],solo=simulate(createCnCharacterPlanningInput(opts(root),source));
  const hitTime=freeze(solo)[0].timeMs;
  const actions=[...root,createCnPlanningSwitchDraft({catalog,id:'aeniss-to-pepe',actorCharacterId:112002,targetCharacterId:101008,startMs:hitTime})];
  const actual=simulate(createCnTeamPlanningInput({...opts(actions),teamSlots:[{characterId:112002},{characterId:101008}],
    baselinesByCharacter:{112002:baseline,101008:baseline}},[source,pepe]));
  writeFileSync('work/cn-team-switch/aeniss-heavy-freeze-switch-proof.json',JSON.stringify({actions,actual},null,2)+'\n');
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'aeniss-to-pepe',accepted:true}));
  const admissions=actual.effects.freezeAdmissions.filter(row=>row.elementId===112002095&&row.timeMs>=hitTime);
  expect(admissions.length).toBeGreaterThan(0);expect(admissions.every(row=>row.admitted===false&&row.reason==='source-attacker-not-controlling')).toBe(true);
  expect(freeze(actual)).toEqual([]);
},120000);

it('keeps the controlling-Hero listener on the real foreground actor at an Aeniss hit/switch boundary',()=>{
  const actions=[createCnPlanningActionDraft({catalog,id:'maple-H',characterId:199008,skillId:19900810,startMs:0}),
    createCnPlanningSwitchDraft({catalog,id:'to-aeniss',actorCharacterId:199008,targetCharacterId:112002,startMs:4000}),
    action('aeniss-H',11200210,14000),createCnPlanningSwitchDraft({catalog,id:'to-pepe',actorCharacterId:112002,targetCharacterId:101008,startMs:14700})];
  const actual=simulate(createCnTeamPlanningInput({planning,teamSlots:[{characterId:199008},{characterId:112002},{characterId:101008}],
    baseline,baselinesByCharacter:{199008:{...baseline,grade:2},112002:baseline,101008:baseline},actions},[maple,source,pepe]));
  writeFileSync('work/cn-team-switch/aeniss-heavy-freeze-controller-proof.json',JSON.stringify({actions,actual},null,2)+'\n');
  expect(actual.pendingDamageActions).toEqual([]);
  const casts=actual.effects.layers.filter(row=>row.kind==='native-passive-skill-start');
  expect(casts.some(row=>row.actorId==='actor-199008')).toBe(true);
  expect(casts.filter(row=>row.timeMs>=14700).every(row=>row.actorId!=='actor-112002')).toBe(true);
  const denied=actual.effects.freezeAdmissions.filter(row=>row.elementId===112002095&&row.timeMs>=14700);
  expect(denied.length).toBeGreaterThan(0);expect(denied.every(row=>!row.admitted)).toBe(true);
  const extra=actual.effects.sourceDamageEvents.filter(row=>row.elementId===199008403&&row.triggerActionId==='to-pepe:enter');
  const byCause=new Map();for(const row of extra){const values=byCause.get(row.causedByHitKey)??[];values.push(row);byCause.set(row.causedByHitKey,values);}
  const overlapping=[...byCause.values()].filter(rows=>rows.length>1);expect(overlapping.length).toBeGreaterThan(0);
  for(const rows of overlapping){expect(new Set(rows.map(row=>row.sourceListenerId)).size).toBe(rows.length);expect(new Set(rows.map(row=>row.id)).size).toBe(rows.length);}
  expect(new Set(extra.map(row=>row.id)).size).toBe(extra.length);
},120000);
