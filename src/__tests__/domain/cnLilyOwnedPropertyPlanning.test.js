import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_102001.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

it('applies the real E parent ATK buff to a window-qualified Q, then removes it before a late Q',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const data=createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>data});
  const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:102001,skillId,startMs});
  const run=async(id,actions)=>{
    const result=await runtime({id,kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,actions,
      teamSlots:[{characterId:102001}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100}}});
    expect(result.error).toBeUndefined();expect(result.ok).toBe(true);expect(result.report.wholeCharacterAccepted).toBe(false);
    return result.report;
  };
  const e=await run('native-E',[action('E',10200112,0)]),q=await run('native-Q',[action('Q',10200113,0)]);
  const properties=e.effects.layers.filter(event=>event.elementId===102001119&&event.kind==='native-property-layer-injection'&&event.applied);
  expect(properties).toHaveLength(5);expect(properties.every(event=>event.parentElementId===102001137&&event.valueRaw===400)).toBe(true);
  expect(e.effects.layers.filter(event=>event.elementId===102001119&&event.kind==='native-owned-property-remove')).toHaveLength(5);
  expect(properties[0].effectName).toBe('攻击 +4%');expect(properties[0].sourceEffectName).toBe('减防');
  expect(e.unhandled.actionEffects.some(event=>event.elementId===102001137)).toBe(false);
  expect(e.unhandled.actionEffects.some(event=>event.elementId===102001135)).toBe(false);
  expect(e.effects.layers.some(event=>event.kind==='native-deferred-receive-listener'&&event.elementId===102001110&&event.executionDeferred)).toBe(true);
  const last=Math.max(...properties.map(event=>event.timeMs));
  const early=e.interruptWindows.filter(window=>window.dispatchKind==='stop-current-skill'&&window.inputPermissions.skill3)
    .flatMap(window=>window.observedUpdateTimes).filter(time=>time>last).sort((a,b)=>a-b)[0];
  const stop=e.mainSkillLifecycles.find(life=>life.actionId==='E').stoppedAtMs;
  const good=await run('early-Q',[action('E',10200112,0),action('Q',10200113,early)]);
  const afterMain=await run('after-main-Q',[action('E',10200112,0),action('Q',10200113,Math.ceil((stop+20)/20)*20)]);
  const expiry=e.effects.layers.filter(event=>event.elementId===102001119&&event.kind==='native-owned-property-remove').at(-1).timeMs;
  const late=await run('after-buff-Q',[action('E',10200112,0),action('Q',10200113,expiry+20)]);
  const damage=(report,id)=>report.deltas.filter(delta=>delta.actionId===id&&delta.trackKey==='enemyHpDamage').reduce((sum,delta)=>sum+delta.delta,0);
  writeFileSync('work/cn-team-switch/cull-lily-owned-corrected.json',JSON.stringify({e,q,good,afterMain,late,expiry},null,2)+'\n');
  expect(damage(good,'E')).toBe(damage(e,'E')); // The source hits already completed before cancelling the main skill.
  expect(damage(good,'Q')).toBeGreaterThan(damage(q,'Q'));
  // A naturally stopped E still has a live timed parent. Casting Q before
  // its expiry pauses that native lifetime, then loses it during Q's last hit.
  expect(damage(afterMain,'Q')).toBeGreaterThan(damage(q,'Q'));
  expect(damage(afterMain,'Q')).toBeLessThan(damage(good,'Q'));
  expect(damage(late,'Q')).toBe(damage(q,'Q'));
},20000);
