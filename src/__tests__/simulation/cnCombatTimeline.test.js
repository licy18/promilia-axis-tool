import { describe,it,expect } from 'vitest';
import { createCnCombatTimelineAdapter,createCnCombatTimelinePreview,integerizeCnCombatValue } from '../../simulation/mechanics/cnCombatTimelineAdapter';
import { createThreeValueRuntimeStateSnapshots } from '../../simulation/runtime/threeValueRuntimeStateSnapshots';
import { resolveActiveEffectsAt } from '../../simulation/runtime/effectRuntimeTimeline';
import { simulateScenario } from '../../simulation/engine/simulateScenario';
import { compileProject } from '../../simulation/compiler/compileProject';
import { createWorkbenchProject,DEFAULT_WORKBENCH_SELECTION,getWorkbenchGameData } from '../../domain/workbenchProjectFactory';
import formulaFixture from '../../../fixtures/client-intake/cn-native-formulas-2160028.json';

const sourceIdentity={asset:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101007012.asset',localId:'0'};
const scenario=()=>({time:{durationMs:3000},actors:[{id:'a',stats:{maxSp:100},initialEnergy:0}],
  enemy:{id:'e',stats:{maxHp:1000,initialToughness:100,maxToughness:100}},
  actions:[{id:'act',actorId:'a',type:'skill',startMs:0,durationMs:3000}]});
function packet(hitKey,timeMs) {return {hitKey,timeMs,actorId:'a',actionId:'act',targetId:'e',sourceIdentity,
  damage:{mode:'normal',attack:1000,attackRatioBasisPoints:2000,attackerLevel:50,targetDefense:500,critical:false},
  weakness:{breakValue:375,weakBreakDamageRate:1050},energy:{mode:'hit',recoverSp:10700,intervalAllowed:true}};}
function delta(hitKey,timeMs,trackKey='enemyHpDamage') {return {id:`${hitKey}:${trackKey}`,actionId:'act',actorId:'a',hitKey,timeMs,
  trackKey,delta:999,hpDelta:999,applied:true,mechanismContext:{
    action:{actionId:'act',actorId:'a',targetId:'e'},hit:{hitKey,timeMs},
    ownership:{energyOwnerActorId:'a',targetEnemyId:'e'}}};}
function contract() {return {rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[packet('h1',500),packet('h2',1500)],
  markTransitions:[{id:'gain',element:'fire',count:5,timeMs:0,sourceActionId:'act',sourceActorId:'a',sourceIdentity},
    {id:'consume',element:'fire',count:0,timeMs:1000,sourceActionId:'act',sourceActorId:'a',sourceIdentity}]};}
describe('CN integration with existing timeline/state accumulators',()=>{
  it.each([{phase:[0,0]},{phase:[2]}])('reads same-hit wind SP bonuses after the declared native phase $phase',({phase})=>{
    const run=gain=>{
      const s=scenario(),p={...packet('phase-hit',500),sourceSequencePath:[4]};
      const c={...contract(),packets:[p],markTransitions:gain?[{id:'wind-phase',element:'wind',count:5,timeMs:500,
        sourceActionId:'act',sourceActorId:'a',sourceIdentity,sourceSequencePath:[...p.sourceSequencePath,...phase]}]:[]};
      const binding=createCnCombatTimelineAdapter({scenario:s,contract:c});
      return createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta(p.hitKey,500,'selfEnergyChange')],threeValueMechanicsAdapterRegistry:binding.registry});
    };
    expect(run(true).runtimeDeltas[0].delta).toBeGreaterThan(run(false).runtimeDeltas[0].delta);
  });
  it.each([{phase:[0,0],expected:101},{phase:[2],expected:100}])('freezes weakness before AfterDamage but includes BeforeDamage at phase $phase',({phase,expected})=>{
    const s=scenario();Object.assign(s.enemy.stats,{initialToughness:10000,maxToughness:10000});
    const packets=[500,1500].map((timeMs,index)=>({...packet(`weak-phase-${index}`,timeMs),sourceSequencePath:[index+4],
      weakness:{breakValue:100,weakBreakDamageRate:10000,appliedSkillPropertyIds:[222]}}));
    const c={...contract(),packets,markTransitions:[{id:'earth-phase',element:'earth',count:1,timeMs:500,sourceActionId:'act',sourceActorId:'a',sourceIdentity,
      sourceSequencePath:[...packets[0].sourceSequencePath,...phase]}]};
    const binding=createCnCombatTimelineAdapter({scenario:s,contract:c}),result=createThreeValueRuntimeStateSnapshots({scenario:s,
      appliedDeltas:packets.map(p=>delta(p.hitKey,p.timeMs,'enemyToughnessDamage')),threeValueMechanicsAdapterRegistry:binding.registry});
    expect(result.runtimeDeltas.map(row=>row.delta)).toEqual([expected,101]);
  });
  it('keeps future shield receipts out of an earlier preview and settles them at their original time in the full contract',()=>{
    const s=scenario(),c={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'native-ordered',
      packets:[500,1500].map((timeMs,index)=>({hitKey:`h${index+1}`,timeMs,actorId:'a',actionId:'act',targetId:'e',sourceIdentity,
        damage:{mode:'normal',baseDamage:100,attackerLevel:50,targetDefense:0,critical:false,damageType:1,elementType:1}}))};
    c.shieldEvents=[{id:'later-shield',operation:'grant',targetKind:'enemy',targetId:'e',timeMs:1400,sourceSequencePath:[0],combineMode:'cover',
      shield:{id:'later',kind:'value',remaining:100,damageTypes:[9],elementTypes:[10],sourceIdentity}}];
    const original=c.shieldEvents,short={...s,time:{durationMs:1000}},early=createCnCombatTimelinePreview({scenario:short,contract:{...c,packets:c.packets.slice(0,1)}});
    const before=createThreeValueRuntimeStateSnapshots({scenario:short,appliedDeltas:[delta('h1',500)],threeValueMechanicsAdapterRegistry:early.registry});
    expect(before.snapshots[0].after.enemyHp.currentValue).toBe(900);
    expect(early.shieldSettlement.history.some(event=>event.operation==='grant')).toBe(false);
    expect(c.shieldEvents).toBe(original);expect(original[0].timeMs).toBe(1400);
    const full=createCnCombatTimelineAdapter({scenario:s,contract:c});
    const after=createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta('h1',500),delta('h2',1500)],threeValueMechanicsAdapterRegistry:full.registry});
    expect(after.snapshots.map(snapshot=>snapshot.after.enemyHp.currentValue)).toEqual([900,900]);
    expect(full.shieldSettlement.history.find(event=>event.operation==='grant')).toMatchObject({timeMs:1400,shieldId:'later'});
  });
  it('still rejects invalid shield time in previews and events beyond the final observation in full settlement',()=>{
    const s=scenario(),c=contract();c.shieldPolicy='native-ordered';
    const event={id:'bad-shield',operation:'grant',targetKind:'enemy',targetId:'e',sourceSequencePath:[0],combineMode:'cover',
      shield:{id:'bad',kind:'value',remaining:100,damageTypes:[9],elementTypes:[10],sourceIdentity}};
    expect(()=>createCnCombatTimelinePreview({scenario:s,contract:{...c,shieldEvents:[{...event,timeMs:-1}]}})).toThrow('native time/sequence');
    expect(()=>createCnCombatTimelineAdapter({scenario:s,contract:{...c,shieldEvents:[{...event,timeMs:4000}]}})).toThrow('native time/sequence');
  });
  it('schedules dynamic shield grants, Cover and removal around same-frame production hits',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:1000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill');
    const shieldSource={asset:'current/native/shield.asset',localId:'0'};
    const shield=(id,remaining)=>({id,remaining,kind:'value',damageTypes:[9],elementTypes:[10],sourceIdentity:shieldSource});
    const packets=[0,2,4].map((order,i)=>({hitKey:`shield-prod${i}`,timeMs:100,sourceSequencePath:[order],sourceIdentity,
      actorId:action.actorId,actionId:action.id,targetId:s.enemy.id,
      damage:{mode:'normal',baseDamage:100,attackerLevel:50,targetDefense:0,critical:false,damageType:1,elementType:1}}));
    const event=(id,timeMs,order,extra)=>({id,timeMs,sourceSequencePath:[order],targetKind:'enemy',targetId:s.enemy.id,...extra});
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',scheduling:'native-packets',shieldPolicy:'native-ordered',packets,
      initialShields:[shield('old',80)],shieldEvents:[
        event('cover',100,1,{operation:'grant',combineMode:'cover',shield:shield('new',150)}),
        event('remove',100,3,{operation:'remove',shieldId:'new'}),
        event('after-last-hit',200,5,{operation:'grant',combineMode:'cover',shield:shield('tail',25)}),
      ]}});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas.map(d=>d.delta)).toEqual([20,0,100]);
    expect(result.cnShieldSettlement.finalState.map(x=>[x.id,x.remaining])).toEqual([['old',0],['new',0],['tail',25]]);
    expect(result.cnShieldSettlement.history.map(x=>x.operation??'settle')).toEqual(['settle','grant','settle','remove','settle','grant']);
  });
  it('rejects actor shield routing and ambiguous same-frame shield positions',()=>{
    const s=scenario(),p={...packet('h',100),sourceSequencePath:[1]};
    const base={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'native-ordered',packets:[p]};
    const event={id:'remove',operation:'remove',shieldId:'x',timeMs:100,sourceSequencePath:[1],targetKind:'enemy',targetId:'e'};
    expect(()=>createCnCombatTimelineAdapter({scenario:s,contract:{...base,shieldEvents:[event]}})).toThrow('distinct native');
    expect(()=>createCnCombatTimelineAdapter({scenario:s,contract:{...base,shieldEvents:[{...event,targetKind:'actor',targetId:'a'}]}})).toThrow('enemy target');
    expect(()=>createCnCombatTimelineAdapter({scenario:s,contract:{...base,shieldPolicy:'none',shieldEvents:[event]}})).toThrow('native-ordered');
  });
  it('settles native nearest-even float32 ties',()=>{
    expect([0.5,1.5,2.5,3.5,39.375].map(integerizeCnCombatValue)).toEqual([0,2,2,4,39]);
    expect(()=>integerizeCnCombatValue(Infinity)).toThrow();
  });
  it('applies and removes holding Buffs through the existing effect timeline',()=>{
    const binding=createCnCombatTimelineAdapter({scenario:scenario(),contract:contract()});
    const before=resolveActiveEffectsAt(binding.effectTimeline,500,{calculatorOnly:true});
    expect(before).toHaveLength(1);
    expect(before[0].modifiers[0]).toMatchObject({attributeId:1,valueRaw:250});
    expect(resolveActiveEffectsAt(binding.effectTimeline,1500,{calculatorOnly:true})).toHaveLength(0);
  });
  it('deducts current HP with Buff changes, instead of the old generation preview',()=>{
    const s=scenario(),binding=createCnCombatTimelineAdapter({scenario:s,contract:contract()});
    const result=createThreeValueRuntimeStateSnapshots({scenario:s,
      appliedDeltas:[delta('h1',500),delta('h2',1500)],threeValueMechanicsAdapterRegistry:binding.registry});
    expect(result.snapshots[0].after.enemyHp.currentValue).toBe(877);
    expect(result.snapshots[1].after.enemyHp.currentValue).toBe(757);
  });
  it('throws on an unbound packet instead of falling back to 999 preview damage',()=>{
    const s=scenario(),binding=createCnCombatTimelineAdapter({scenario:s,contract:contract()});
    expect(()=>createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta('missing',2000)],threeValueMechanicsAdapterRegistry:binding.registry})).toThrow('packet missing');
  });
  it('caps damage at live HP protection across successive hits',()=>{
    const s=scenario(),c=contract();s.enemy.stats.maxHp=150;c.packets.forEach(p=>p.minimumRemainingHp=10);
    const binding=createCnCombatTimelineAdapter({scenario:s,contract:c});
    const result=createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta('h1',500),delta('h2',1500)],threeValueMechanicsAdapterRegistry:binding.registry});
    expect(result.snapshots[1].after.enemyHp.currentValue).toBe(10);
  });
  it('does not guess same-frame buff visibility or accept unvisited packets',()=>{
    const s=scenario(),c=contract();c.markTransitions[0].timeMs=500;
    const binding=createCnCombatTimelineAdapter({scenario:s,contract:c});
    expect(()=>createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta('h1',500)],threeValueMechanicsAdapterRegistry:binding.registry})).toThrow('same-frame');
    expect(()=>binding.assertComplete()).toThrow('never reached');
  });
  it('rejects unsupported periodic marks and inherited hit-count shields',()=>{
    const s=scenario(),c=contract();c.markTransitions[0].element='light';
    expect(()=>createCnCombatTimelineAdapter({scenario:s,contract:c})).toThrow('periodic');
    s.initialRuntimeState={enemy:{hitCountShields:[{count:1}]}};
    const b=createCnCombatTimelineAdapter({scenario:s,contract:contract()});
    expect(()=>createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta('h1',500)],threeValueMechanicsAdapterRegistry:b.registry})).toThrow('shield');
  });
  it('runs HP, independent weakness and energy through the existing three-state accumulator',()=>{
    const s=scenario(),c=contract();c.packets=c.packets.slice(0,1);
    const binding=createCnCombatTimelineAdapter({scenario:s,contract:c});
    const result=createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[
      delta('h1',500),delta('h1',500,'enemyToughnessDamage'),delta('h1',500,'selfEnergyChange')],threeValueMechanicsAdapterRegistry:binding.registry});
    expect(result.snapshots[2].after.enemyToughness.currentValue).toBe(61);
    expect(result.snapshots[2].after.selfEnergy.currentValue).toBeCloseTo(1.07,4);
    expect(()=>binding.assertComplete()).not.toThrow();
  });
  it('invokes the CN adapter from the production simulateScenario path',()=>{
    // Existing project fixture supplies scheduling only; values below are an
    // explicit CN numerical test contract, not a migrated character package.
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:1000};s.enemy.hpMultiplier=1;
    const baseline=simulateScenario(s);
    const deltas=baseline.threeValueGenerationLayer.deltas.filter(d=>d.applied);
    expect(deltas).toHaveLength(1);
    const d=deltas[0],context=d.mechanismContext;
    const p={...packet(context.hit.hitKey,context.hit.timeMs),actorId:context.action.actorId,
      actionId:context.action.actionId,targetId:s.enemy.id};
    delete p.weakness;delete p.energy;
    const result=simulateScenario(s,{cnCombatContract:{...contract(),markTransitions:[],packets:[p]}});
    expect(result.threeValueRuntimeProjection.summary.enemyHpDelta).toBe(120);
    expect(result.summary.totalRawDamage).toBe(120);
    const snapshots=result.threeValueRuntimeProjection.runtimeStateSnapshots.snapshots;
    expect(snapshots.at(-1).after.enemyHp.currentValue).toBe(880);
  });
  it('schedules native packets and fire DOT through production without old hit placeholders',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:10000};s.enemy.hpMultiplier=1;s.time.durationMs=8000;
    const action=s.actions.find(a=>a.type==='skill');
    const damage={mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:500,
      mastery:40,masteryCriticalChance:0,criticalRandom:0.5};
    const c={...contract(),scheduling:'native-packets',packets:[],markTransitions:[],markConsumptions:[{
      id:'burn',element:'fire',count:2,timeMs:500,actionId:action.id,actorId:action.actorId,
      sourceIdentity,sourceSequencePath:[1],damage,dotDamage:damage,
      firstTickTimeMs:1500,endTimeMs:6500,includeEndTick:true,
    }]};
    const result=simulateScenario(s,{cnCombatContract:c});
    const snapshots=result.threeValueRuntimeProjection.runtimeStateSnapshots.snapshots;
    expect(snapshots).toHaveLength(7);
    expect(snapshots.map(v=>v.timeMs)).toEqual([500,1500,2500,3500,4500,5500,6500]);
    expect(snapshots.at(-1).after.enemyHp.currentValue).toBe(7000);
    expect(result.summary.totalRawDamage).toBe(3000);
  });
  it('consumed water expires and changes target DEF in the same runtime',()=>{
    const s=scenario(),c=contract();s.time.durationMs=18000;
    c.markTransitions=[];c.packets=[packet('h1',500),packet('h2',16000)];
    c.markConsumptions=[{id:'water',element:'water',count:5,timeMs:100,actionId:'act',actorId:'a',
      sourceIdentity,sourceSequencePath:[0],damage:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:500,
        mastery:0,masteryCriticalChance:0,criticalRandom:1}}];
    const b=createCnCombatTimelineAdapter({scenario:s,contract:c});
    const result=createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta('h1',500),delta('h2',16000)],threeValueMechanicsAdapterRegistry:b.registry});
    expect(result.snapshots.map(v=>v.before.enemyHp.currentValue-v.after.enemyHp.currentValue)).toEqual([121,120]);
  });
  it('carries ordered shields across hits before live HP protection',()=>{
    const s=scenario(),c=contract();c.markTransitions=[];c.shieldPolicy='native-ordered';
    c.initialShields=[{id:'count',kind:'hit-count',remaining:1,damageTypes:[9],elementTypes:[10],sourceIdentity},
      {id:'value',kind:'value',remaining:50,damageTypes:[9],elementTypes:[10],sourceIdentity}];
    c.packets.forEach(p=>Object.assign(p.damage,{damageType:1,elementType:1}));
    const b=createCnCombatTimelineAdapter({scenario:s,contract:c});
    const result=createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta('h1',500),delta('h2',1500)],threeValueMechanicsAdapterRegistry:b.registry});
    expect(result.snapshots.map(v=>v.after.enemyHp.currentValue)).toEqual([1000,930]);
    expect(b.shieldSettlement.history[0].after).toEqual([{id:'count',remaining:0},{id:'value',remaining:50}]);
  });
  it('settles light consumption as separate overlimit and real hits in production',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:10000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill');
    const c={...contract(),scheduling:'native-packets',packets:[],markTransitions:[],markConsumptions:[{
      id:'light',element:'light',count:2,timeMs:100,actionId:action.id,actorId:action.actorId,
      sourceIdentity,sourceSequencePath:[1],
      damage:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:500,mastery:40,masteryCriticalChance:0,criticalRandom:1},
      realDamage:{mode:'real',attack:1000,inBreak:true,breakDamageUp:1},
    }]};
    const result=simulateScenario(s,{cnCombatContract:c});
    expect(result.summary.totalRawDamage).toBe(2160);
    const snapshots=result.threeValueRuntimeProjection.runtimeStateSnapshots.snapshots;
    expect(snapshots.map(v=>v.after.enemyHp.currentValue)).toEqual([9040,7840]);
    expect(snapshots[1].runtimeCalculatorInvocation.output.calculationTrace.map(x=>x.name)).not.toContain('unified-defense');
    c.shieldPolicy='native-ordered';
    for(const [kind,capacity,remaining]of [['value',2000,1040],['hit-count',3,2]]){
      c.initialShields=[{id:'s',kind,remaining:capacity,damageTypes:[9],elementTypes:[10],sourceIdentity}];
      const shielded=simulateScenario(s,{cnCombatContract:c}),states=shielded.threeValueRuntimeProjection.runtimeStateSnapshots.snapshots;
      expect(states.map(value=>value.after.enemyHp.currentValue)).toEqual([10000,8800]);
      expect(shielded.cnShieldSettlement.finalState).toMatchObject([{id:'s',remaining}]);
      expect(shielded.cnShieldSettlement.history).toHaveLength(1);
    }
  });
  it('evaluates current native grade formula before production damage settlement',()=>{
    const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
    s.enemy.stats={...s.enemy.stats,maxHp:1000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill'),parameters=Array(26).fill(0);
    Object.assign(parameters,{0:2000,6:10000,16:1000,17:2000,18:3000,20:4000});
    const p={hitKey:'native-formula',timeMs:100,actionId:action.id,actorId:action.actorId,targetId:s.enemy.id,sourceIdentity,
      damage:{mode:'normal',attack:1000,attackerLevel:50,targetDefense:500,critical:false,
        nativeFormula:formulaFixture.programs.find(f=>f.id===2),formulaParameters:parameters,
        formulaContext:{selfActorId:action.actorId,sourceActorId:action.actorId,sourceHeroGrade:6}}};
    const result=simulateScenario(s,{cnCombatContract:{...contract(),scheduling:'native-packets',packets:[p],markTransitions:[]}});
    expect(result.summary.totalRawDamage).toBe(240);
    const snapshot=result.threeValueRuntimeProjection.runtimeStateSnapshots.snapshots[0];
    expect(snapshot.after.enemyHp.currentValue).toBe(760);
    expect(snapshot.runtimeCalculatorInvocation.output.calculationTrace[0]).toMatchObject({name:'native-base-formula',formulaId:2,value:400});
    const withBuff=simulateScenario(s,{cnCombatContract:{...contract(),scheduling:'native-packets',packets:[p],
      markTransitions:[{id:'fire',element:'fire',count:5,timeMs:0,sourceActorId:action.actorId,sourceActionId:action.id,sourceIdentity}]}});
    expect(withBuff.summary.totalRawDamage).toBe(246);
    p.damage.formulaContext.sourceActorId='unbound-source';
    expect(()=>simulateScenario(s,{cnCombatContract:{...contract(),scheduling:'native-packets',packets:[p],markTransitions:[]}})).toThrow('entity context');
  });
});
