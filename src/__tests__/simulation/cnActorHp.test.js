import { describe,it,expect } from 'vitest';
import { simulateScenario } from '../../simulation/engine/simulateScenario';
import { createCnCombatTimelineAdapter } from '../../simulation/mechanics/cnCombatTimelineAdapter';
import { compileProject } from '../../simulation/compiler/compileProject';
import { createWorkbenchProject,DEFAULT_WORKBENCH_SELECTION,getWorkbenchGameData } from '../../domain/workbenchProjectFactory';
import catalog from '../../data/generated/cn-equipment-catalog.json';
import { resolveActiveEffectsAt } from '../../simulation/runtime/effectRuntimeTimeline';

function fixture() {
  const s=compileProject(createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION),getWorkbenchGameData());
  s.enemy.stats={...s.enemy.stats,maxHp:1000};s.enemy.hpMultiplier=1;
  const [a,b]=s.actors;
  s.actions.push(...[a,b].map(actor=>({id:`receive-${actor.id}`,actorId:actor.id,type:'annotation',name:'原生受击',startMs:100,durationMs:0})));
  const sourceIdentity={asset:'current/native/enemy-damage.asset',localId:'0'};
  const damage={mode:'normal',baseDamage:100,attackerLevel:50,targetDefense:0,critical:false,damageType:1,elementType:1};
  const incoming=(id,actor,order)=>({hitKey:id,actorId:actor.id,actionId:`receive-${actor.id}`,targetId:actor.id,
    attackerEnemyId:s.enemy.id,timeMs:100,sourceSequencePath:[order],sourceIdentity,incomingDamage:{...damage}});
  const shield=(id,remaining)=>({id,remaining,kind:'value',damageTypes:[9],elementTypes:[10],sourceIdentity:{asset:'current/actor-shield.asset',localId:'0'}});
  const c={rulesetId:'cn-pc-0.3.0.6',build:'2160028',scheduling:'native-packets',shieldPolicy:'native-ordered',
    actorHpBaselines:{[a.id]:{initialHp:500,maxHp:1000},[b.id]:{initialHp:800,maxHp:1000}},initialActorShields:{[a.id]:[shield('initial',80)]},
    packets:[incoming('a-before',a,0),incoming('a-after',a,2),incoming('b-hit',b,3)],shieldEvents:[{
      id:'actor-grant',operation:'grant',combineMode:'cover',targetKind:'actor',targetId:a.id,timeMs:100,sourceSequencePath:[1],shield:shield('new',150)}]};
  return {s,c,a,b,incoming};
}

describe('CN actor HP in the shared runtime accumulator',()=>{
  function reactive(level=10) {
    const f=fixture();f.s.time.durationMs=32000;f.a.loadout.nativeEquipment=[];
    f.c.initialActorShields={};f.c.shieldEvents=[];f.c.actorHpBaselines[f.a.id]={initialHp:300,maxHp:1000};
    f.c.nativeEquipment={catalog,baseAttributesByActor:{[f.a.id]:[{id:1,value:1000}]},additionalSkillEntriesByActor:{[f.a.id]:[{skillEntryId:1005,level}]},events:[]};
    f.hit=(id,time,order,amount)=>({...f.incoming(id,f.a,order),timeMs:time,incomingDamage:{...f.incoming(id,f.a,order).incomingDamage,baseDamage:amount},
      afterReceiveDamage:{emitted:true,battleTimeSeconds:time/1000,sourceSequencePath:[order+1],externalElementLayers:{199999156:0},shieldPropertyValues:{122:0,123:0,124:0}}});
    return f;
  }
  it.each([10,11,12,13,14,15])('uses post-settlement HP for level %s 生息 and the strict 20-percent threshold',level=>{
    const f=reactive(level);f.c.packets=[f.hit('threshold',100,0,100),f.hit('below',200,2,1)];
    const result=simulateScenario(f.s,{cnCombatContract:f.c});
    expect(result.cnEquipmentEvents.filter(e=>e.passed).map(e=>[e.hpAfter,e.shieldAmount])).toEqual([[199,100]]);
    expect(result.cnActorShieldSettlement[f.a.id].finalState.at(-1).remaining).toBe(100);
    expect(result.summary.totalRawDamage).toBe(0);
    const effects=result.threeValueRuntimeProjection.effectTimeline;
    expect(resolveActiveEffectsAt(effects,19699,{targetKind:'actor',targetId:f.a.id,calculatorOnly:true})).toHaveLength(1);
    expect(resolveActiveEffectsAt(effects,19700,{targetKind:'actor',targetId:f.a.id,calculatorOnly:true})).toHaveLength(0);
    expect(result.eventLog.some(e=>e.sourceIdentity?.causedByHitKey==='below')).toBe(true);
    expect(result.actionEffectRelationGraph.summary.effectNodeCount).toBe(1);
  });
  it('grants before a later same-frame hit and observes the native 20-second cooldown',()=>{
    const f=reactive();f.c.packets=[f.hit('threshold',100,0,100),f.hit('proc',200,2,1),f.hit('absorbed',200,5,50),
      f.hit('overflow',400,7,60),f.hit('too-early',20199,9,1),f.hit('refresh',20200,11,1)];
    const result=simulateScenario(f.s,{cnCombatContract:f.c});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.snapshots.map(s=>s.after.actorHp.currentValue)).toEqual([200,199,199,189,188,187]);
    expect(result.cnEquipmentEvents.filter(e=>e.passed).map(e=>e.hitKey)).toEqual(['proc','refresh']);
    expect(result.cnActorShieldSettlement[f.a.id].finalState.map(s=>s.remaining)).toEqual([0,100]);
  });
  it('does not infer external layers, shield properties or native event emission',()=>{
    const f=reactive();f.c.packets=[f.hit('proc',100,0,101)];
    delete f.c.packets[0].afterReceiveDamage.externalElementLayers;
    expect(()=>simulateScenario(f.s,{cnCombatContract:f.c})).toThrow('external element layers');
    f.c.packets[0].afterReceiveDamage.externalElementLayers={199999156:1};
    expect(simulateScenario(f.s,{cnCombatContract:f.c}).cnActorShieldSettlement[f.a.id].finalState).toHaveLength(0);
    f.c.packets[0].afterReceiveDamage.externalElementLayers={199999156:0};delete f.c.packets[0].afterReceiveDamage.shieldPropertyValues;
    expect(()=>simulateScenario(f.s,{cnCombatContract:f.c})).toThrow('resolved property');
    f.c.packets[0].afterReceiveDamage={emitted:false};
    expect(simulateScenario(f.s,{cnCombatContract:f.c}).cnActorShieldSettlement[f.a.id].finalState).toHaveLength(0);
    delete f.c.packets[0].afterReceiveDamage;
    expect(()=>simulateScenario(f.s,{cnCombatContract:f.c})).toThrow('emission state');
  });
  it('uses Q16 shield bonuses and floors capacity instead of damage rounding',()=>{
    const f=reactive();f.c.actorHpBaselines[f.a.id]={initialHp:1000,maxHp:10015};f.c.packets=[f.hit('proc',100,0,1)];
    expect(simulateScenario(f.s,{cnCombatContract:f.c}).cnActorShieldSettlement[f.a.id].finalState.at(-1).remaining).toBe(1001);
    f.c.packets[0].afterReceiveDamage.shieldPropertyValues={122:0.5,123:0.25,124:0.25};
    expect(simulateScenario(f.s,{cnCombatContract:f.c}).cnActorShieldSettlement[f.a.id].finalState.at(-1).remaining).toBe(2253);
  });
  it('requires native sorting data when the generated shield coexists with another configuration',()=>{
    const f=reactive();f.c.actorHpBaselines[f.a.id].initialHp=199;
    f.c.initialActorShields={[f.a.id]:[{id:'other',remaining:30,kind:'value',damageTypes:[9],elementTypes:[10],
      sourceIdentity:{asset:'current/other-shield.asset',localId:'0'},nativeOrder:{endTimeQ16:'655360',elementId:20,instanceId:1}}]};
    f.c.packets=[f.hit('proc',100,0,1)];
    expect(()=>simulateScenario(f.s,{cnCombatContract:f.c})).toThrow('ordering tuples');
    f.c.packets[0].afterReceiveDamage.shieldOrder={endTimeQ16:'1310720',instanceId:2};
    const result=simulateScenario(f.s,{cnCombatContract:f.c});
    expect(result.cnActorShieldSettlement[f.a.id].finalState.map(x=>x.remaining)).toEqual([29,100]);
  });
  it('rejects a reaction whose source range crosses a later same-frame hit',()=>{
    const f=reactive();f.c.packets=[f.hit('first',100,0,101),f.hit('second',100,2,1)];
    f.c.packets[0].afterReceiveDamage.sourceSequencePath=[3];
    expect(()=>simulateScenario(f.s,{cnCombatContract:f.c})).toThrow('finish before the next');
  });
  it('applies real damage directly to actor HP after a reactive shield appears',()=>{
    const f=reactive();f.c.packets=[f.hit('proc',100,0,101),f.hit('real',200,2,1)];
    f.c.packets[1].incomingDamage.mode='real';
    const result=simulateScenario(f.s,{cnCombatContract:f.c});
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.snapshots.map(row=>row.after.actorHp.currentValue)).toEqual([199,198]);
    expect(result.cnActorShieldSettlement[f.a.id].finalState.at(-1).remaining).toBe(100);
    expect(result.cnActorShieldSettlement[f.a.id].history.some(row=>row.hitKey==='real')).toBe(false);
  });
  it('isolates two actors, consumes only the receiver shield and leaves enemy damage totals unchanged',()=>{
    const {s,c,a,b}=fixture();
    const attack=s.actions.find(x=>x.type==='skill'&&x.actorId===a.id);
    c.packets.push({hitKey:'outgoing',actorId:a.id,actionId:attack.id,targetId:s.enemy.id,timeMs:100,sourceSequencePath:[4],
      sourceIdentity:{asset:'current/native/hero-damage.asset',localId:'0'},
      damage:{mode:'normal',baseDamage:60,attackerLevel:50,targetDefense:0,critical:false,damageType:1,elementType:1}});
    const result=simulateScenario(s,{cnCombatContract:c});
    const states=result.threeValueRuntimeProjection.runtimeStateSnapshots;
    expect(states.runtimeDeltas.map(d=>[d.trackKey,d.delta])).toEqual([['actorHpDamage',20],['actorHpDamage',0],['actorHpDamage',100],['enemyHpDamage',60]]);
    expect(states.runtimeDeltas.slice(0,3).map(d=>d.actorHpDelta)).toEqual([20,0,100]);
    expect(states.actorHpByActor.map(x=>[x.actorId,x.finalState.currentValue])).toEqual([[a.id,480],[b.id,700]]);
    expect(states.snapshots.slice(0,3).every(x=>x.before.enemyHp.currentValue===1000&&x.after.enemyHp.currentValue===1000)).toBe(true);
    expect(states.snapshots.at(-1).after.enemyHp.currentValue).toBe(940);
    expect(result.summary.totalRawDamage).toBe(60);
    expect(result.cnActorShieldSettlement[a.id].finalState.map(x=>x.remaining)).toEqual([0,50]);
    expect(result.cnActorShieldSettlement[b.id].finalState).toHaveLength(0);
  });
  it('uses the shared HP floor and cannot consume another actor baseline',()=>{
    const {s,c,a}=fixture();c.shieldPolicy='none';c.initialActorShields={};c.shieldEvents=[];c.packets=c.packets.slice(0,1);
    c.packets[0].incomingDamage.baseDamage=1000;c.packets[0].minimumRemainingHp=1;
    const result=simulateScenario(s,{cnCombatContract:c});
    expect(result.summary.totalRawDamage).toBe(0);
    expect(result.threeValueRuntimeProjection.runtimeStateSnapshots.actorHpByActor.find(x=>x.actorId===a.id).finalState.currentValue).toBe(1);
    delete c.actorHpBaselines[a.id];
    expect(()=>createCnCombatTimelineAdapter({scenario:s,contract:c})).toThrow('actor baseline');
  });
  it('rejects wrong attacker, mixed outgoing damage, and a failed-skill-dependent receiver anchor',()=>{
    const {s,c,a}=fixture();
    c.packets[0].attackerEnemyId='unknown';
    expect(()=>createCnCombatTimelineAdapter({scenario:s,contract:c})).toThrow('enemy attacker');
    c.packets[0].attackerEnemyId=s.enemy.id;c.packets[0].damage=c.packets[0].incomingDamage;
    expect(()=>createCnCombatTimelineAdapter({scenario:s,contract:c})).toThrow('enemy attacker');
    delete c.packets[0].damage;c.packets[0].actionId=s.actions.find(x=>x.type==='skill'&&x.actorId===a.id).id;
    expect(()=>createCnCombatTimelineAdapter({scenario:s,contract:c})).toThrow('independent receiver annotation');
  });
  it('rejects a forged HP receiver and global order regression across different actors',()=>{
    const {s,c,a,b}=fixture(),binding=createCnCombatTimelineAdapter({scenario:s,contract:c});
    const calculate=binding.registry.adaptersByTrack.actorHpDamage.calculate;
    const input=(p,actorId)=>({trackKey:'actorHpDamage',action:{actionId:p.actionId,actorId:p.actorId},
      hit:{hitKey:p.hitKey,timeMs:p.timeMs},stateBefore:{actorHp:{actorId,currentValue:800}}});
    expect(()=>calculate(input(c.packets[2],a.id))).toThrow('actor HP target mismatch');
    expect(calculate(input(c.packets[2],b.id)).delta).toBe(100);
    expect(()=>calculate(input(c.packets[0],a.id))).toThrow('global native time/source order');
  });
});
