import {it,expect} from 'vitest';
import {buildSpecialHeavyInput} from '../../../work/cb3-cn-2302423/build-special-heavy-input.mjs';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import windSource from '../../../fixtures/client-intake/cn-xiaoyu-special-heavy-wind-2302423.json';

it.each([0,1])('runs special-heavy form %i from its real action into both projectile stages',async form=>{
  const input=await buildSpecialHeavyInput(form);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const cn=run.trace.cnCombat;
  expect(cn.cnBulletRuns.spawns.map(s=>s.bulletId)).toEqual([form===0?101010017:101010018]);
  expect(cn.cnBulletRuns.colliderChanges).toHaveLength(1);
  expect(cn.cnBulletRuns.ownEvents).toHaveLength(1);
  const parentId=cn.cnActionProgramRuns.spawns[0].instanceId;
  const parentContacts=cn.cnBulletRuns.contacts.filter(e=>e.bulletInstanceId===parentId).flatMap(e=>e.trace);
  expect(parentContacts.some(e=>e.reason==='repeat-interval')).toBe(true);
  expect(parentContacts.filter(e=>e.admitted&&e.elapsedMs!=null).every(e=>e.elapsedMs>=(form===0?200:150))).toBe(true);
  const childContacts=cn.cnBulletRuns.contacts.filter(e=>e.bulletInstanceId!==parentId).flatMap(e=>e.trace);
  expect(childContacts.some(e=>e.reason==='repeat-interval')).toBe(true);
  expect(childContacts.filter(e=>e.admitted&&e.elapsedMs!=null).every(e=>e.elapsedMs>=80)).toBe(true);
  expect(cn.cnBulletRuns.ownEvents[0].ownElements.map(e=>e.elementId)).toEqual([101010219,101010218,101010220,510010]);
  expect(cn.threeValue.runtimeDeltas.some(d=>d.trackKey==='enemyHpDamage'&&d.delta>0)).toBe(true);
  const c=input.cnCombatContract;
  c.actionLayerBindings.objects=[...new Map([...c.actionLayerBindings.objects,...windSource.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(cn.cnBulletRuns.ownEvents.map(e=>[e.id,true]))};
  c.automaticWindConsumption={damageByActor:{xiaoyu:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:0,masteryCriticalChance:0,criticalRandom:1}}};
  c.automaticWindMarks={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{},refundObserver:{
    injectionPolicy:'native-synchronous-execute',admissionByTriggerId:{},stackSource:windSource.objects.find(o=>o.data.fields.elementConfigId===750),
    controllingActorPolicy:'single-actor-reference',clock:{policy:'stationary-unscaled-reference',phaseOrder:'after-source-events',stepMs:20}}};
  const bound=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input).trace.cnCombat;
  expect(bound.cnBulletRuns.ownEvents[0].status).toBe('bound-to-own-effect-handlers');
  expect(bound.cnBulletRuns.unhandled.some(e=>e.reason==='bullet-own-element-binding-required')).toBe(false);
  expect(bound.cnWindMarkGains.refundObserverJournal.filter(e=>e.kind==='listener-applied')).toHaveLength(1);
  expect(bound.cnWindMarkGains.refundObserverJournal.filter(e=>e.kind==='listener-expired')).toHaveLength(1);
  expect(bound.cnWindMarkGains.resolvedConsumptions).toEqual([]); // The source reference starts without wind.
});
