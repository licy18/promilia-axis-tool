import { describe, expect, it } from 'vitest';
import roster from '../../data/cn3217420PlanningCatalog.json';
import { CN_STATIC_HANDOFF_CATALOG, buildCnStaticHandoffGuide,
  lookupCnStaticActionBestCutoffMs, lookupCnStaticHandoffEntry } from '../../domain/cnStaticHandoffCatalog';
import {projectCnPlanningTimeline,resolveCnNextPresentationHint,resolveCnPlanningAppendSuggestion,
  resolveCnStaticHandoffGuide} from '../../domain/cnPlanningTimeline';
import {CN_PLANNING_MODE,createCnPlanningActionDraft,normalizeCnPlanning} from '../../domain/cnPlanningDraft';

const kinds = ['normal-attack', 'charged-attack', 'star-skill', 'ultimate', 'switch'];
const lookup = (characterId, skillId) => lookupCnStaticHandoffEntry({ characterId, skillId });

describe('frozen 3217420 handoff catalog', () => {
  it('covers all public heroes with bounded source-derived times and cutoffs', () => {
    const { entries, characterIds, sourceSnapshotId, schemaVersion, reference } = CN_STATIC_HANDOFF_CATALOG;
    expect(schemaVersion).toBe(1);
    expect(sourceSnapshotId).toBe('cn-pc-3217420');
    expect(characterIds).toEqual(roster.characters.map(hero => hero.characterId).sort((a, b) => a - b));
    expect(characterIds).toHaveLength(23);
    expect(entries.filter(entry=>!entry.sourceContext)).toHaveLength(173);
    const identities = new Set();
    const assertTime = value => {
      expect(Number.isSafeInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(reference.observationMs);
    };
    for (const entry of entries) {
      const identity = JSON.stringify([entry.characterId, entry.skillId, entry.controlId, entry.formIndex, entry.actionKind,entry.sourceContext]);
      expect(identities.has(identity)).toBe(false);
      identities.add(identity);
      if (entry.naturalStopDeltaMs != null) assertTime(entry.naturalStopDeltaMs);
      if (entry.lastDamageDeltaMs != null) assertTime(entry.lastDamageDeltaMs);
      expect(Object.keys(entry.transitions)).toEqual(kinds);
      const safe = [];
      for (const row of Object.values(entry.transitions)) {
        expect(['verified', 'candidate', 'unknown', 'blocked']).toContain(row.status);
        for (const [field, value] of Object.entries(row))
          if (field.endsWith('DeltaMs') && value != null) assertTime(value);
        for (const hold of row.holdAttackConditions ?? []) {
          assertTime(hold.firstUpdateDeltaMs);
          assertTime(hold.conditionalDeltaMs);
          expect(hold.conditionalDeltaMs).toBeGreaterThanOrEqual(hold.firstUpdateDeltaMs);
        }
        if (row.safeDeltaMs != null) {
          expect(row.status).toBe('verified');
          expect(typeof row.stopsPredecessor).toBe('boolean');
          if (row.safeDeltaMs > 0 && row.stopsPredecessor) safe.push(row.safeDeltaMs);
        }
      }
      const best = safe.length && entry.naturalStopDeltaMs != null
        ? Math.min(entry.naturalStopDeltaMs, ...safe) : null;
      expect(entry.bestCutoffDeltaMs).toBe(best);
    }
    expect(new Set(entries.map(entry => entry.characterId))).toEqual(new Set(characterIds));
    for (const characterId of characterIds) expect(new Set(entries.filter(row => row.characterId === characterId)
      .map(row => row.actionKind))).toEqual(new Set(kinds.slice(0, 4)));
  });

  it('preserves the seven witnessed Xiaoyu forms and keeps different predecessors separate',()=>{
    const entries=CN_STATIC_HANDOFF_CATALOG.entries.filter(entry=>entry.characterId===101010);
    const derived=entries.filter(entry=>entry.sourceContext);
    expect(entries.filter(entry=>!entry.sourceContext)).toHaveLength(8);
    expect(new Set(derived.map(entry=>`${entry.controlId}/${entry.formIndex}`))).toEqual(new Set([
      '10101042/0','10101042/1','10101010/1','10101010/2','10101001/1','10101004/1','10101005/1',
    ]));
    expect(derived.filter(entry=>entry.controlId===10101042&&entry.formIndex===0)
      .map(entry=>entry.sourceContext.predecessorControlId).filter((id,index,ids)=>ids.indexOf(id)===index).sort()).toEqual([10101005,10101012]);
    expect(derived.filter(entry=>entry.controlId===10101042&&entry.formIndex===1)
      .map(entry=>entry.sourceContext.predecessorControlId).filter((id,index,ids)=>ids.indexOf(id)===index).sort()).toEqual([10101005,10101012,10101013]);
    expect(new Set(derived.map(entry=>entry.sourceContext.grade))).toEqual(new Set([0,6]));
    for(const entry of entries){
      expect(Object.keys(entry.derivationWindows)).toEqual(kinds.slice(0,4));
      for(const windows of Object.values(entry.derivationWindows))for(const window of windows){
        expect(window.minDeltaMs).toBeGreaterThanOrEqual(0);
        expect(window.maxDeltaMs).toBeGreaterThanOrEqual(window.minDeltaMs);
        expect(window.maxDeltaMs%20).toBe(0);
        if(window.bestCutoffDeltaMs!=null)expect(window.bestCutoffDeltaMs).toBeLessThanOrEqual(window.naturalStopDeltaMs);
      }
    }
    expect(lookupCnStaticHandoffEntry({characterId:101010,controlId:10101042,formIndex:0,actionKind:'charged-attack'})).toBeNull();
  });

  it('resolves drag-time forms synchronously at measured bridge and stance boundaries',()=>{
    const actorId='actor-101010';
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:roster});
    const move=(id,skillId,startMs=0)=>createCnPlanningActionDraft({catalog:roster,id,skillId,startMs,characterId:101010});
    const e=move('e',10101012),r=move('r',10101013);
    const h=(actions,targetStartMs,extra={})=>resolveCnNextPresentationHint({actions,targetStartMs,actorId,
      next:{actorId,inputType:2,skillId:10101010},prefixKey:'axis',...extra});
    expect(h([e],1740)).toMatchObject({controlId:10101042,formIndex:0,windowMinMs:1740,windowMaxMs:2400,
      display:{variantKey:'special-heavy'},prefixKey:'axis'});
    expect(h([e],2400)).toMatchObject({controlId:10101042,formIndex:0});
    expect(h([e],2420)).toMatchObject({controlId:10101010,formIndex:0,display:{variantKey:'heavy'}});
    const opener=[0,360,980,1780,2300].map((startMs,index)=>move('opening-'+index,10101001,startMs));
    const a5=opener.at(-1);
    expect(h(opener,3160,{report:{
      actions:[{id:a5.id,startMs:2300,skillId:10101005}],
      mainSkillLifecycles:[{actionId:a5.id,controlId:10101005,formIndex:0}],
    }})).toMatchObject({controlId:10101042,formIndex:0,display:{variantKey:'special-heavy'}});
    expect(h([r,move('e',10101012,5200)],6940)).toMatchObject({controlId:10101042,formIndex:1,display:{variantKey:'enhanced-special-heavy'}});
    expect(h([r],5160)).toMatchObject({controlId:10101042,formIndex:1});
    expect(h([r],5700)).toMatchObject({controlId:10101042,formIndex:1,windowMinMs:5160,windowMaxMs:5700});
    expect(h([r],5720)).toMatchObject({controlId:10101010,formIndex:2});
    expect(h([r],5160,{report:{actions:[],stanceWindows:[],observationEndMs:30000}}))
      .toMatchObject({controlId:10101042,formIndex:1});
    expect(h([move('h0',10101010),move('e',10101012,2000)],3740,
      {report:{actions:[],stanceWindows:[],observationEndMs:30000}})).toBeNull();
    expect(h([r],5800)).toMatchObject({controlId:10101010,formIndex:2});
    const normal=targetStartMs=>resolveCnNextPresentationHint({actions:[r],targetStartMs,actorId,
      next:{actorId,inputType:1,skillId:10101001}});
    expect(normal(5160)).toMatchObject({controlId:10101042,formIndex:1});
    expect(normal(5700)).toMatchObject({controlId:10101042,formIndex:1,windowMinMs:5160,windowMaxMs:5700});
    expect(normal(5720)).toMatchObject({controlId:10101001,formIndex:1});
    expect(normal(5800)).toMatchObject({controlId:10101001,formIndex:1});
    expect(h([e],1740,{gesture:'hold'})).toBeNull();
    const actions=[e,move('h',10101010,1740)];
    const result=projectCnPlanningTimeline({planning,actions});
    expect(result.find(action=>action.id==='h')).toMatchObject({provisionalDerived:true,skillId:10101042,
      display:{variantKey:'special-heavy'},presentationHint:{naturalDurationMs:4660}});
    const settled=projectCnPlanningTimeline({planning,actions,current:true,report:{
      actions:[{id:'h',skillId:10101042,startMs:1740}],
      mainSkillLifecycles:[{actionId:'h',controlId:10101042,formIndex:0,stoppedAtMs:6400,termination:'configured-frame-count'}],
    }}).find(action=>action.id==='h');
    expect(settled).toMatchObject({skillId:10101042,display:{variantKey:'special-heavy'},timing:{status:'computed'}});
    expect(settled).not.toHaveProperty('provisionalDerived');
    const chain=projectCnPlanningTimeline({planning,actions:[r,
      ...[5800,7020,8500,9400].map((startMs,index)=>move('combo-'+index,10101001,startMs))]});
    expect(chain.slice(1).map(action=>action.presentationHint?.controlId)).toEqual([10101001,10101004,10101005,10101042]);
  });

  it('keeps an unresolved derived form out of the verified base-heavy and switch rows',()=>{
    const actorId='actor-101010';
    const actions=[{id:'h',actorId,type:'skill',skillId:10101042,inputSkillId:10101010,startMs:1000,
      inputActionKind:'charged-attack',mainLifecycle:{controlId:10101042,formIndex:42,stoppedAtMs:5000,termination:'configured-frame-count'}}];
    const selector={actorId,actions,observationMs:30000};
    for(const next of [{type:'skill',skillId:10101013,actionKind:'ultimate'},{type:'switch',targetCharacterId:199001}]){
      expect(resolveCnStaticHandoffGuide({...selector,...next})).toMatchObject({
        status:'candidate',reason:'unverified-derived-handoff',skipVerification:true,safe:null,naturalStopMs:5000,
      });
    }
  });

  it('keeps a verified live SP rejection even when the frozen opening has a safe point',()=>{
    const actorId='actor-101010',actionId='e';
    const actions=[createCnPlanningActionDraft({id:actionId,skillId:10101012,startMs:0,characterId:101010})];
    const options={actions,actorId,skillId:10101013,actionKind:'ultimate',observationMs:30000,
      prefixKey:'no-energy',staticHandoffCatalog:true};
    const opening=resolveCnStaticHandoffGuide(options);
    expect(opening).toMatchObject({status:'verified',safe:{inputAtMs:1480}});
    const blocked={...opening,source:'core',status:'blocked',safe:null,earliest:null,reasons:['handoff-insufficient-sp']};
    expect(resolveCnPlanningAppendSuggestion({...options,handoffGuides:[blocked],
      handoffQuery:{actorId,actionId,next:opening.next}}))
      .toMatchObject({startMs:null,status:'blocked',reasons:['handoff-insufficient-sp']});
  });

  it.each([
    [101010, 10101012, 'ultimate', 1480],
    [112002, 11200201, 'star-skill', 120],
    [112002, 11200201, 'normal-attack', 200],
    [112002, 11200212, 'normal-attack', 980],
    [107002, 10700212, 'ultimate', 960],
    [108002, 10800212, 'ultimate', 520],
  ])('keeps the executable reference timing for %i/%i → %s', (characterId, skillId, kind, safeDeltaMs) => {
    expect(lookup(characterId, skillId)?.transitions[kind]).toMatchObject({ status: 'verified', safeDeltaMs });
  });

  it('uses a real cutoff for Xiaoyu E and leaves unknown Ruby damage unset', () => {
    expect(lookupCnStaticActionBestCutoffMs({ characterId: 101010, skillId: 10101012 })).toMatchObject({
      bestCutoffDeltaMs: 1480, naturalStopDeltaMs: 4620, verified: true,
    });
    expect(lookup(101010, 10101012)?.transitions.switch).toMatchObject({ status: 'verified', safeDeltaMs: 20, stopsPredecessor: false });
    expect(lookup(103002, 10300210)?.transitions.ultimate).toMatchObject({ status: 'unknown', safeDeltaMs: null });
  });

  it('resolves the default action kind and accepts the matching exact continuation form', () => {
    const first = lookup(112002, 11200201);
    expect(lookupCnStaticHandoffEntry({ characterId: 112002, actionKind: 'normal-attack' })).toBe(first);
    expect(first.formIndex).toBe(0);
    const second = lookup(112002, 11200202);
    expect(second).toBeTruthy();
    const exact = { characterId: 112002, controlId: second.controlId, formIndex: second.formIndex };
    expect(lookupCnStaticHandoffEntry({ ...exact, skillId: 11200201 })).toBe(second);
    expect(lookupCnStaticHandoffEntry({ ...exact, formIndex: 257 })).toBeNull();
    expect(Object.isFrozen(second.transitions.ultimate)).toBe(true);
  });

  it('converts relative points, aligns cooldowns and withholds clipped tail verification', () => {
    const actorId = 'actor-101010';
    const next = { actorId, inputType: 4, skillId: 10101013 };
    const selector = { characterId: 101010, actorId, actionId: 'first', startedAtMs: 2000,
      skillId: 10101012, next, prefixKey: 'axis', observationMs: 30000 };
    const guide = buildCnStaticHandoffGuide(selector);
    expect(guide).toMatchObject({ source: 'static-catalog', prefixKey: 'axis', naturalStopMs: 6620, status: 'verified',
      earliest: { inputAtMs: 2020 }, sustained: { inputAtMs: 2020, gesture: 'buffer' }, safe: { inputAtMs: 3480 } });
    expect(Object.isFrozen(guide.safe)).toBe(true);
    const aligned = buildCnStaticHandoffGuide({ ...selector,
      cooldownReadiness: [{ actorId, inputSkillId: 10101013, ready: false, nextReadyAtMs: 3701 }] });
    expect(aligned).toMatchObject({ status: 'candidate', earliest: { inputAtMs: 3720 }, safe: { inputAtMs: 3720 },
      reasons: expect.arrayContaining(['static-handoff-cooldown-aligned']) });
    const luluka = buildCnStaticHandoffGuide({ ...selector, characterId: 108002, actorId: 'actor-108002',
      skillId: 10800212, observationMs: 12000, next: { actorId: 'actor-108002', inputType: 4, skillId: 10800213 } });
    expect(luluka).toMatchObject({ status: 'unknown', safe: null,
      reasons: expect.arrayContaining(['static-handoff-observation-incomplete']) });
  });

  it('treats a ready cooldown snapshot as evidence from its own tick forward', () => {
    const actorId = 'actor-112002';
    const selector = {
      characterId: 112002, actorId, actionId: 'A1', skillId: 11200201, startedAtMs: 22000, observationMs: 30000,
      next: { actorId, inputType: 3, skillId: 11200212 },
    };
    // Default 3217420 Worker after E@0 and A1 tap@22000. Appending E at
    // 22120 is rejected, while 24020 and 26100 are accepted.
    const readiness = { actorId, inputSkillId: 11200212, skillId: 11200212, slot: 3,
      ready: true, fromMs: 26120, nextReadyAtMs: 26120, remainingMs: -6.805419921875 };
    const guide = readiness => buildCnStaticHandoffGuide({ ...selector, cooldownReadiness: [readiness] });
    expect(guide(readiness)).toMatchObject({
      status: 'candidate', earliest: { inputAtMs: 26120 }, safe: { inputAtMs: 26120 }, stopsPredecessor: null,
      reasons: expect.arrayContaining(['static-handoff-cooldown-aligned']),
    });
    expect(guide({ ...readiness, fromMs: 22000, nextReadyAtMs: 22000 }))
      .toMatchObject({ status: 'verified', earliest: { inputAtMs: 22020 }, safe: { inputAtMs: 22120 } });
    expect(guide({ ...readiness, actorId: 'actor-101010' }))
      .toMatchObject({ status: 'verified', safe: { inputAtMs: 22120 } });
  });

  it.each([
    [101010, 10101012, 10101013, 4, 4620, 0, 1480],
    [112002, 11200201, 11200212, 3, 4100, 24000, 120],
  ])('keeps the frozen opening for %i with the corresponding live ready snapshot', (
    characterId, skillId, nextSkillId, inputType, naturalStopMs, cooldownMs, safeMs,
  ) => {
    const actorId = `actor-${characterId}`, actionId = 'first';
    const fromMs = naturalStopMs + 20;
    const readiness = {
      actorId, inputSkillId: nextSkillId, skillId: nextSkillId, slot: inputType, cooldownMs, mode: 'default',
      ready: true, initialReference: 'idle-recovered', remainingRawQ16: '0', fromMs, nextReadyAtMs: fromMs,
    };
    const report = {
      identity: { sourceSnapshotId: 'cn-pc-3217420-planning' }, planningAdapter: { characterId },
      actions: [{ id: actionId, actorId, skillId, skillLevel: 1, startMs: 0, endMs: naturalStopMs }],
      mainSkillLifecycles: [{ actionId, controlId: skillId, formIndex: 0, startedAtMs: 0 }],
      triggeredSkillCasts: [], teamSwitches: null, cooldownReadiness: [readiness],
    };
    const baseline = { initialEnergy: 100, grade: 0, nativePanel: 0, nativeLoadout: 0, firstPassiveStartup: 0 };
    const selector = {
      characterId, actorId, actionId, startedAtMs: 0, skillId, observationMs: 30000,
      next: { actorId, inputType, skillId: nextSkillId },
    };
    const guide = (report, baseline) => buildCnStaticHandoffGuide({ ...selector, cooldownContext: { report, baseline } });
    const candidate = { status: 'candidate', safe: { inputAtMs: fromMs }, stopsPredecessor: null };
    expect(guide(report, baseline)).toMatchObject({
      status: 'verified', safe: { inputAtMs: safeMs }, stopsPredecessor: true,
    });
    expect(buildCnStaticHandoffGuide({ ...selector, cooldownReadiness: [readiness] })).toMatchObject(candidate);
    expect(guide({ ...report, actions: [...report.actions, { id: 'previous', actorId, skillId: nextSkillId }] }, baseline))
      .toMatchObject(candidate);
    expect(guide({ ...report, effects: { cooldownModifications: [{ actorId, skillId: nextSkillId, setCurrent: true }] } }, baseline))
      .toMatchObject(candidate);
    expect(guide(report, { ...baseline, grade: 6 })).toMatchObject(candidate);
    expect(buildCnStaticHandoffGuide({ ...selector, observationMs: naturalStopMs - 20, cooldownContext: { report, baseline } }))
      .toMatchObject({ status: 'unknown', safe: null, naturalStopMs: null });
  });

  it('binds a hero guide to the public skill of the measured successor', () => {
    const actorId = 'actor-101010';
    const guide = next => buildCnStaticHandoffGuide({
      characterId: 101010, actorId, actionId: 'E', skillId: 10101012, startedAtMs: 0, next,
    });
    for (const next of [
      { inputType: 4, skillId: 10101013 },
      { actionKind: 'ultimate', inputType: undefined, skillId: 10101013 },
      { skillId: 10101013 },
      { inputType: 4 },
    ]) {
      expect(guide(next)).toMatchObject({ status: 'verified', next: { inputType: 4, skillId: 10101013 },
        safe: { inputAtMs: 1480 } });
      expect(JSON.parse(guide(next).nextActionKey)).toEqual([actorId, 4, 10101013, null, null, 'tap', null]);
    }
    expect(guide({ inputType: 4, skillId: 11200213 })).toBeNull();
    expect(guide({ inputType: 4, skillId: 10101012 })).toBeNull();
    expect(guide({ inputType: 4, actionKind: 'star-skill', skillId: 10101013 })).toBeNull();
    expect(guide({ inputType: 9, actionKind: 'ultimate', skillId: 10101013 })).toBeNull();
    expect(guide({ inputType: 4, skillId: 10101013, gesture: 'hold' })).toMatchObject({
      status: 'candidate', safe: null, stopsPredecessor: null,
    });
  });

  it('reserves verified switch points for the distinct replayed partner', () => {
    const actorId = 'actor-101010';
    const guide = (targetActorId, extra) => buildCnStaticHandoffGuide({
      characterId: 101010, actorId, actionId: 'E', skillId: 10101012, startedAtMs: 0,
      next: { inputType: 'switch', targetActorId, ...extra },
    });
    expect(guide('actor-199001')).toMatchObject({
      status: 'verified', safe: { inputAtMs: 20 }, stopsPredecessor: false,
    });
    expect(guide('actor-112002')).toMatchObject({
      status: 'candidate', safe: null, earliest: { inputAtMs: 20 }, stopsPredecessor: null,
    });
    expect(guide(actorId)).toBeNull();
    expect(guide('actor-999999')).toBeNull();
    expect(guide(undefined)).toBeNull();
    expect(guide('actor-199001', { skillId: 10101013 })).toBeNull();
  });
});
