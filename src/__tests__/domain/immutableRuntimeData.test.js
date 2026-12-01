import {it,expect} from 'vitest';
import {createImmutableRuntimeSource,cloneRuntimeData,snapshotRuntimeDefinition} from '../../domain/immutableRuntimeData';
import {prepareCnRuntimeDefinitions} from '../../domain/cnRuntimeDefinitions';
import {hashCanonicalValue} from '../../simulation/headless/canonicalSerialization';
it('shares only deeply immutable definitions and isolates every mutable simulation state',()=>{
  const original={library:{rows:[{id:1,fields:{value:7}}]},actor:{hp:10},aliases:[]};
  original.aliases.push(original.actor);
  const prepared=createImmutableRuntimeSource(original,source=>[source.library]);
  const first=cloneRuntimeData(prepared),second=cloneRuntimeData(prepared);
  expect(first.library).toBe(second.library);expect(Object.isFrozen(first.library.rows[0].fields)).toBe(true);
  expect(()=>{first.library.rows[0].fields.value=9;}).toThrow(TypeError);
  first.actor.hp=0;expect(second.actor.hp).toBe(10);expect(prepared.actor.hp).toBe(10);expect(original.actor.hp).toBe(10);
  expect(first.aliases[0]).toBe(first.actor);expect(hashCanonicalValue(second)).toBe(hashCanonicalValue(original));
});
it('keeps native structured-clone behavior for unmarked input and copied runtime roots',()=>{
  const original={rows:[{id:1}],date:new Date('2026-10-17T00:00:00Z'),map:new Map([['a',1]])};
  const copy=cloneRuntimeData(original);copy.rows[0].id=2;expect(original.rows[0].id).toBe(1);
  expect(copy.date).toEqual(original.date);expect(copy.map).toEqual(original.map);
  const prepared=createImmutableRuntimeSource({definitions:{value:1},state:{v:1}},source=>[source.definitions]);
  const first=cloneRuntimeData(prepared),second=cloneRuntimeData(first);first.state.v=2;
  expect(second.definitions).toBe(prepared.definitions);expect(second.state.v).toBe(1);
  const unusual=JSON.parse('{"__proto__":{"value":7},"definitions":{"v":1}}');
  const safe=cloneRuntimeData(createImmutableRuntimeSource(unusual,source=>[source.definitions]));
  expect(Object.hasOwn(safe,'__proto__')).toBe(true);expect(Object.getPrototypeOf(safe)).toBe(Object.prototype);
  expect(hashCanonicalValue(safe)).toBe(hashCanonicalValue(unusual));
});
it('reuses a known immutable definition while preserving fresh snapshots of later mutable edits',()=>{
  const original=[{fields:{value:7}}],first=snapshotRuntimeDefinition(original);
  expect(snapshotRuntimeDefinition(first)).toBe(first);
  original[0].fields.value=8;
  const second=snapshotRuntimeDefinition(original);
  expect(first[0].fields.value).toBe(7);expect(second[0].fields.value).toBe(8);expect(second).not.toBe(first);
  const shallow=Object.freeze([{fields:{value:9}}]),snapshot=snapshotRuntimeDefinition(shallow);
  shallow[0].fields.value=10;expect(snapshot[0].fields.value).toBe(9);expect(Object.isFrozen(snapshot[0].fields)).toBe(true);
});
it('shares prepared recovery source definitions while keeping project and runtime values detached',()=>{
 const original={project:{actions:[]},gameData:{heroBundles:[]},cnCombatContract:{automaticActionPrograms:{templates:[{
  program:{instructions:[]},recoveryIdsBySource:{'damage.asset|0':'recover-1'}}]}},state:{sp:100}};
 original.cnCombatContract.automaticBulletBirths={templates:[{recoveryIdsBySource:{'bullet.asset|0':'recover-2'}}]};
 const prepared=prepareCnRuntimeDefinitions(original),copy=cloneRuntimeData(prepared);
 const map=prepared.cnCombatContract.automaticActionPrograms.templates[0].recoveryIdsBySource;
 expect(copy.cnCombatContract.automaticActionPrograms.templates[0].recoveryIdsBySource).toBe(map);
 expect(Object.isFrozen(map)).toBe(true);expect(()=>{map['damage.asset|0']='changed';}).toThrow();
 const bulletMap=prepared.cnCombatContract.automaticBulletBirths.templates[0].recoveryIdsBySource;
 expect(copy.cnCombatContract.automaticBulletBirths.templates[0].recoveryIdsBySource).toBe(bulletMap);
 expect(Object.isFrozen(bulletMap)).toBe(true);
 original.cnCombatContract.automaticActionPrograms.templates[0].recoveryIdsBySource['damage.asset|0']='new-source';
 expect(map['damage.asset|0']).toBe('recover-1');
 copy.state.sp=0;copy.project.actions.push({id:'new-action'});
 expect(prepared.state.sp).toBe(100);expect(prepared.project.actions).toEqual([]);
 const revised=prepareCnRuntimeDefinitions(original).cnCombatContract.automaticActionPrograms.templates[0].recoveryIdsBySource;
 expect(revised).not.toBe(map);expect(revised['damage.asset|0']).toBe('new-source');
});
