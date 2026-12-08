import { describe,it,expect,vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createCnCombatTimelineAdapter,createCnCombatTimelinePreview,integerizeCnCombatValue } from '../../simulation/mechanics/cnCombatTimelineAdapter';
import { CN_PET_BATTLE_CLEAR_POLICY,compileCnNativeActorPropertyInjection,compileCnObservedNativePropertyModifiers,resolveCnDamagePropertyCondition,supportsCnNativeActorPropertySource } from '../../simulation/mechanics/cnActorPropertyEffects';
import { CN_PUBLIC_BETA_BUILD,CN_PUBLIC_BETA_RULESET,CN_PUBLIC_BETA_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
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

  it('supports extended 3217420 actor property attributes, conditions, frequency semantics and clearType=72',()=>{
    const constFormula5={id:5,formula:[{elementType:0,value:1000}]};
    const constFormula3={id:3,formula:[{elementType:0,value:0.15}]};
    const formulas=[constFormula5,constFormula3];
    const mkProp=(id,{attr,calc=1,check=0,combine=3,combineNum=0,clear=0,time=-1,freq=0,freqType=0,conds=[],tags=[],fn2=5}={})=>({
      source:{type:'ConfigTChangePropertyElementParams',assetPath:`Assets/ast_${id}.asset`,localId:'0'},
      data:{fields:{
        elementConfigId:id,attributeID:{rawValue:attr},calculateType:{rawValue:calc},changeType:{rawValue:0},
        checkType:{rawValue:check},combineType:{rawValue:combine},combineNumber:combineNum,
        clearType:{rawValue:clear},inheritType:{rawValue:0},mutuallyExclusiveId:0,time,frequency:freq,frequencyType:{rawValue:freqType},
        executeTargetType:{rawValue:0},cancelWithTags:[],defaultPropertyTags:tags,defaultConditions:conds,
        changePeopertyConditionArrayDatas:[],formulaParams:{fields:{function_1:1,function_2:fn2,formulaParamValues:Array(10).fill(0)}},
      }},
    });
    const cond=fields=>({fields:{
      conditionType:{rawValue:fields.conditionType},targetType:{rawValue:fields.targetType??1},
      entityElementalType:{rawValue:fields.entityElementalType??1023},elementTag:{rawValue:fields.elementTag??0},
      skillTag:{rawValue:fields.skillTag??0},subConditionType_Element:{rawValue:fields.subConditionType??0},
      elementId:fields.elementId??0,maxChangeCount:fields.maxChangeCount??5,targetMonsterTypeMask:fields.targetMonsterTypeMask??0,
    }});

    // 5101210: attributeId=31 (lifesteal) in dynamicExtra; 5101201: attributeId=5 (max HP %) in dynamicPercent
    const lifeSteal=mkProp(510121001,{attr:31,calc:1});
    const maxHpPct=mkProp(510120102,{attr:5,calc:2,fn2:3});
    expect(supportsCnNativeActorPropertySource(lifeSteal,1,null,false,formulas)).toBe(true);
    expect(supportsCnNativeActorPropertySource(maxHpPct,1,null,false,formulas)).toBe(true);

    // 5101222: checkType=2, conditionType=1 (enemy element mask), freq=9999999/freqType=1
    const elMaskCalc=mkProp(510122201,{attr:21,calc:1,check:2,freq:9999999,freqType:1,conds:[cond({conditionType:1,targetType:1,entityElementalType:512})]});
    expect(resolveCnDamagePropertyCondition(elMaskCalc)).toEqual({policy:'source-entity-element-mask-on-damage',targetType:1,elementMask:512});
    expect(supportsCnNativeActorPropertySource(elMaskCalc,1,null,false,formulas)).toBe(true);

    // 5101607: checkType=0, conditionType=1, combineType=4 (stackable)
    const elMaskStack=mkProp(510160702,{attr:21,calc:1,check:0,combine:4,combineNum:10,clear:64,time:5000,conds:[cond({conditionType:1,targetType:1,entityElementalType:64})]});
    expect(supportsCnNativeActorPropertySource(elMaskStack,1,null,CN_PET_BATTLE_CLEAR_POLICY,formulas,true)).toBe(true);
    expect(supportsCnNativeActorPropertySource(elMaskStack,1,null,CN_PET_BATTLE_CLEAR_POLICY,formulas,false)).toBe(false);

    // 5101209 / 5101615: checkType=2, conditionType=3 (elementTag 312/100), freq=-1/freqType=1
    const tag312=mkProp(510120901,{attr:21,calc:1,check:2,freq:-1,freqType:1,conds:[cond({conditionType:3,targetType:1,elementTag:312,maxChangeCount:999999})]});
    expect(resolveCnDamagePropertyCondition(tag312)).toEqual({policy:'source-element-tag-count-on-damage',targetType:1,elementTag:312,maxChangeCount:999999});
    expect(supportsCnNativeActorPropertySource(tag312,1,null,false,formulas)).toBe(true);

    // 5101305 / 5101211: checkType=2, conditionType=4 (elementId=40, elementTag=51/0, subCondition=1, maxChangeCount=999999)
    const el40Atk=mkProp(510130501,{attr:1,calc:2,check:2,fn2:3,conds:[cond({conditionType:4,targetType:1,elementId:40,elementTag:51,subConditionType:1,maxChangeCount:9999999})]});
    const el40CritDmg=mkProp(510121101,{attr:8,calc:1,check:2,freq:-1,freqType:1,conds:[cond({conditionType:4,targetType:1,elementId:40,subConditionType:1,maxChangeCount:999999})]});
    expect(resolveCnDamagePropertyCondition(el40Atk)).toEqual({policy:'source-target-element-count-on-damage',elementId:40,maxChangeCount:9999999});
    expect(supportsCnNativeActorPropertySource(el40Atk,1,null,false,formulas)).toBe(true);
    expect(supportsCnNativeActorPropertySource(el40CritDmg,1,null,false,formulas)).toBe(true);

    // 5101614: checkType=2, conditionType=7 (targetMonsterTypeMask=2)
    const monsterMask=mkProp(510161401,{attr:1,calc:2,check:2,fn2:3,conds:[cond({conditionType:7,targetType:1,targetMonsterTypeMask:2})]});
    expect(resolveCnDamagePropertyCondition(monsterMask)).toEqual({policy:'source-target-monster-type-on-damage',targetType:1,monsterTypeMask:2});
    expect(supportsCnNativeActorPropertySource(monsterMask,1,null,false,formulas)).toBe(true);

    // 520169: checkType=1 + conditionType=5 skillTag=14 (both combine=3 and combine=4)
    const contTag14=mkProp(520169004,{attr:21,calc:1,check:1,combine:4,combineNum:3,clear:64,conds:[cond({conditionType:5,targetType:0,skillTag:14})]});
    expect(resolveCnDamagePropertyCondition(contTag14)).toEqual({policy:'source-continuous-active-skill-tag',skillTag:14});
    expect(supportsCnNativeActorPropertySource(contTag14,1,null,CN_PET_BATTLE_CLEAR_POLICY,formulas)).toBe(true);
    expect(compileCnObservedNativePropertyModifiers({element:contTag14,formulas,evaluate:()=>({value:500})}))
      .toEqual([expect.objectContaining({attributeId:21,valueRaw:500,calculationCondition:{policy:'source-continuous-active-skill-tag',skillTag:14}})]);

    // clearType=72 (8|64 = sourceExitBattleFieldClear | ExitBattleClear): supported under CN_PET_BATTLE_CLEAR_POLICY and rejected for unsupported bits (e.g. 128 BreakClear)
    const clear72=mkProp(510140101,{attr:1,calc:2,combine:4,combineNum:3,clear:72,fn2:3});
    const clear128=mkProp(510140199,{attr:1,calc:2,combine:4,combineNum:3,clear:128,fn2:3});
    expect(supportsCnNativeActorPropertySource(clear72,1,null,CN_PET_BATTLE_CLEAR_POLICY,formulas)).toBe(true);
    expect(supportsCnNativeActorPropertySource(clear128,1,null,CN_PET_BATTLE_CLEAR_POLICY,formulas)).toBe(false);
    const compiled72=compileCnNativeActorPropertyInjection({
      scenario:{...scenario(),sourceProject:{metadata:{cnBossScenario:{enemyAttacks:false}}}},
      event:{id:'pet-clear72',actorId:'a',actionId:'act',timeMs:0,sourceSequencePath:[0,0],targetEntityId:'pet:a:500046',
        sourceEntityId:'pet:a:500046',nativePetCastId:'cast-1',nativePetInstanceId:'pet:a:500046',
        fixedBattleReference:{battleActive:true},targetRandomSamples:{0:0}},
      element:clear72,layerCount:1,index:0,evaluate:id=>({value:id===1?1:0.15,trace:[]}),
      sourceExitReference:CN_PET_BATTLE_CLEAR_POLICY,formulas,
    });
    expect(compiled72.command.sourceIdentity).toMatchObject({clearType:72,clearPolicy:CN_PET_BATTLE_CLEAR_POLICY,clearSourceActorId:'pet:a:500046'});
  });

  it('evaluates extended calculationCondition policies in timeline adapter without guessing missing target parameters',()=>{
    const runWith=({modifier,enemyExtra={},observedTargetElements=[],observedCasts=[]})=>{
      const s=scenario();
      Object.assign(s.enemy,enemyExtra);
      s.cnObservedPropertyEffects={commands:[{
        id:'cond-mod',effectId:'cond-mod-eff',effectName:'条件属性',operation:'apply',targetKind:'actor',targetId:'a',
        timeMs:0,durationMs:null,stackMode:'replace',stackDelta:1,maxStacks:1,sourceActionId:'act',sourceActorId:'a',
        sourceSequencePath:[0,0],sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
        sourceIdentity,modifiers:[modifier],
      }]};
      const p={...packet('cond-hit',500),sourceSequencePath:[5],damage:{...packet('cond-hit',500).damage,damageUp:0,critical:false}};
      const c={...contract(),packets:[p],markTransitions:[],
        recordedPropertyEffects:{observedTargetElements,observedCasts}};
      const binding=createCnCombatTimelineAdapter({scenario:s,contract:c});
      const snap=createThreeValueRuntimeStateSnapshots({scenario:s,appliedDeltas:[delta(p.hitKey,500,'enemyHpDamage')],
        threeValueMechanicsAdapterRegistry:binding.registry});
      return {damage:snap.runtimeDeltas[0].delta,checks:binding.layerInjections.journal.filter(j=>j.kind==='native-damage-property-condition')};
    };

    const base=runWith({modifier:{kind:'battle-property',attributeId:21,bucket:'dynamicExtra',valueRaw:0,propertyTags:[],scaleWithStacks:true}}).damage;

    // 1) conditionType=1 enemy element mask: match (512 -> 1<<9) vs mismatch (64) vs missing (explicit entity-element-mask-missing)
    const maskMod={kind:'battle-property',attributeId:21,bucket:'dynamicExtra',valueRaw:5000,propertyTags:[],scaleWithStacks:true,
      calculationCondition:{policy:'source-entity-element-mask-on-damage',targetType:1,elementMask:512}};
    expect(runWith({modifier:maskMod,enemyExtra:{elementTypes:[9]}}).damage).toBeGreaterThan(base);
    expect(runWith({modifier:maskMod,enemyExtra:{elementTypes:[6]}}).damage).toBe(base);
    const missingMask=runWith({modifier:maskMod});
    expect(missingMask.damage).toBe(base);
    expect(missingMask.checks[0]).toMatchObject({passed:false,applied:false,reason:'entity-element-mask-missing'});

    // 2) conditionType=3 elementTag count (multi-count scaling + clamp to maxChangeCount)
    const tagMod={kind:'battle-property',attributeId:21,bucket:'dynamicExtra',valueRaw:2000,propertyTags:[],scaleWithStacks:true,
      calculationCondition:{policy:'source-element-tag-count-on-damage',targetType:1,elementTag:312,maxChangeCount:2}};
    const oneTag=runWith({modifier:tagMod,observedTargetElements:[{elementId:9001,tags:[312],startTimeMs:0,startSequencePath:[0],stopTimeMs:null}]}).damage;
    const threeTagsClamped=runWith({modifier:tagMod,observedTargetElements:[
      {elementId:9001,tags:[312],startTimeMs:0,startSequencePath:[0],stopTimeMs:null},
      {elementId:9002,tags:[312],startTimeMs:0,startSequencePath:[1],stopTimeMs:null},
      {elementId:9003,tags:[312],startTimeMs:0,startSequencePath:[2],stopTimeMs:null},
    ]});
    expect(oneTag).toBeGreaterThan(base);
    expect(threeTagsClamped.damage).toBeGreaterThan(oneTag);
    expect(threeTagsClamped.checks[0]).toMatchObject({rawCount:3,count:2,maxChangeCount:2,passed:true,applied:true});

    // 3) conditionType=7 target monster type mask: match (enemyType=1 -> 1<<1=2) vs mismatch (enemyType=0) vs missing (no default guess)
    const monsterMod={kind:'battle-property',attributeId:21,bucket:'dynamicExtra',valueRaw:5000,propertyTags:[],scaleWithStacks:true,
      calculationCondition:{policy:'source-target-monster-type-on-damage',targetType:1,monsterTypeMask:2}};
    expect(runWith({modifier:monsterMod,enemyExtra:{enemyType:1}}).damage).toBeGreaterThan(base);
    expect(runWith({modifier:monsterMod,enemyExtra:{enemyType:0}}).damage).toBe(base);
    const missingMonster=runWith({modifier:monsterMod});
    expect(missingMonster.damage).toBe(base);
    expect(missingMonster.checks[0]).toMatchObject({passed:false,applied:false,reason:'target-monster-type-missing'});

    // 4) checkType=1 continuous active skillTag=14
    const contMod={kind:'battle-property',attributeId:21,bucket:'dynamicExtra',valueRaw:5000,propertyTags:[],scaleWithStacks:true,
      calculationCondition:{policy:'source-continuous-active-skill-tag',skillTag:14}};
    expect(runWith({modifier:contMod,observedCasts:[{entityId:'a',skillTags:[14],startTimeMs:0,startSequencePath:[0],stopTimeMs:null}]}).damage).toBeGreaterThan(base);
    expect(runWith({modifier:contMod,observedCasts:[{entityId:'a',skillTags:[13],startTimeMs:0,startSequencePath:[0],stopTimeMs:null}]}).damage).toBe(base);
  });

  it('dispatches BeforeDamage(1), AfterCrit(25) and AfterDamage(2) listeners for nativePetInstanceId through production worker runtime',async()=>{
    const baseSource=JSON.parse(readFileSync('work/cn-open-beta-3217420/abyss-replay/pet-passives-batch/pet-source-500467.json','utf8'));
    const buildOverride=({withBefore=false,withAfter=false}={})=>{
      const src=structuredClone(baseSource);
      const rootProg=src.controls.find(c=>c.controlId===5101218).program;
      const injectOwn=rootProg.instructions.find(i=>i.opcode==='inject-own');
      const baseTrig=src.objects.find(o=>o.data?.fields?.elementConfigId===510121801);
      const baseProp=src.objects.find(o=>o.data?.fields?.elementConfigId===510121802);
      if(withBefore){
        const trig=structuredClone(baseTrig),prop=structuredClone(baseProp);
        trig.key='Assets/test_pet_before_trig.asset|0';trig.source={...trig.source,assetPath:'Assets/test_pet_before_trig.asset',localId:'0'};
        trig.data.fields.elementConfigId=520201001;trig.data.fields.triggerParam1=1;
        trig.data.fields.triggerConditionList=[{fields:{conditionParam1:11,conditionParam2:14,conditionParam3:0,conditionParam4:0,conditionParamList:[]}}];
        trig.data.fields.triggerEffectList[0].fields.targetElementUID={assetPath:'Assets/test_pet_before_prop.asset',localId:'0',null:false};
        prop.key='Assets/test_pet_before_prop.asset|0';prop.source={...prop.source,assetPath:'Assets/test_pet_before_prop.asset',localId:'0'};
        prop.data.fields.elementConfigId=520201004;prop.data.fields.attributeID={enumType:'EBattlePropertyType',rawValue:21};
        prop.data.fields.calculateType={enumType:'EPropertyCalculateType',rawValue:1};
        prop.data.fields.combineType={enumType:'EElementCombineType',rawValue:4};prop.data.fields.combineNumber=20;prop.data.fields.time=16000;
        prop.data.fields.formulaParams.fields.function_2=5;
        prop.data.fields.formulaParams.fields.formulaParamValues=[5000,0,0,0,0,0,10000,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
        src.objects.push(trig,prop);
        injectOwn.fields.elementDataList.push({localId:'0',assetPath:'Assets/test_pet_before_trig.asset',null:false});
        injectOwn.ownElements.push({sourceKey:'Assets/test_pet_before_trig.asset|0',type:'ConfigTTriggerElementParams',elementId:520201001,resolved:true});
      }
      if(withAfter){
        const trig=structuredClone(baseTrig),prop=structuredClone(baseProp);
        trig.key='Assets/test_pet_after_trig.asset|0';trig.source={...trig.source,assetPath:'Assets/test_pet_after_trig.asset',localId:'0'};
        trig.data.fields.elementConfigId=510160901;trig.data.fields.triggerParam1=2;
        trig.data.fields.triggerConditionList=[];
        trig.data.fields.triggerEffectList[0].fields.targetElementUID={assetPath:'Assets/test_pet_after_prop.asset',localId:'0',null:false};
        prop.key='Assets/test_pet_after_prop.asset|0';prop.source={...prop.source,assetPath:'Assets/test_pet_after_prop.asset',localId:'0'};
        prop.data.fields.elementConfigId=510160902;prop.data.fields.attributeID={enumType:'EBattlePropertyType',rawValue:21};
        prop.data.fields.calculateType={enumType:'EPropertyCalculateType',rawValue:1};
        prop.data.fields.combineType={enumType:'EElementCombineType',rawValue:4};prop.data.fields.combineNumber=10;prop.data.fields.time=10000;
        prop.data.fields.formulaParams.fields.function_2=5;
        prop.data.fields.formulaParams.fields.formulaParamValues=[1000,0,0,0,0,0,10000,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
        src.objects.push(trig,prop);
        injectOwn.fields.elementDataList.push({localId:'0',assetPath:'Assets/test_pet_after_trig.asset',null:false});
        injectOwn.ownElements.push({sourceKey:'Assets/test_pet_after_trig.asset|0',type:'ConfigTTriggerElementParams',elementId:510160901,resolved:true});
      }
      return src;
    };
    const runPlan=async({sourceOverride})=>{
      vi.stubEnv('MODE','cn-boss-public-beta');
      vi.resetModules();
      try{
        const [{createCurrentCnPlanning,createCnPlanningActionDraft,resolveCnPlanningSource},{CN_PLANNING_REFERENCE_BASELINE:defaults},{createCnPlanningWorkerRuntime},{getCnPetCommandAction}]=await Promise.all([
          import('../../domain/cnPlanningDraft'),
          import('../../domain/cnPlanningCalculation'),
          import('../../features/workbench/cnPlanningWorkerRuntime'),
          import('../../domain/cnPetPlanning'),
        ]);
        const planning=createCurrentCnPlanning(),{catalog}=resolveCnPlanningSource(planning);
        const characterId=199008;
        const worker=createCnPlanningWorkerRuntime({loadPetSource:async()=>sourceOverride});
        return await worker({
          kind:'cn-planning',bossScope:true,resultMode:'full',
          options:{
            actions:[
              createCnPlanningActionDraft({id:'E',catalog,characterId,skillId:19900812,startMs:6900}),
              createCnPlanningActionDraft({id:'command',catalog,characterId,skillId:getCnPetCommandAction(characterId,catalog.sourceSnapshotId).skillId,startMs:7900}),
            ],
            planning,teamSlots:[{characterId}],
            baseline:{...defaults,nativePanel:true,initialEnergy:100,maxHp:10000000},observationMs:15000,
            petDeployments:[{ownerActorId:`actor-${characterId}`,petId:500467,petLevel:34,initialSp:100,signatureLevel:1,
              combatAttributes:{1:340,3:75,5:6000,7:0,229:260,230:120}}],
          },
        });
      }finally{
        vi.unstubAllEnvs();
        vi.resetModules();
      }
    };

    const plain=await runPlan({sourceOverride:buildOverride({withBefore:false,withAfter:false})});
    const withListeners=await runPlan({sourceOverride:buildOverride({withBefore:true,withAfter:true})});
    expect(plain.ok,plain.error).toBe(true);
    expect(withListeners.ok,withListeners.error).toBe(true);
    expect(withListeners.report.unhandled.actionEffects).toEqual([]);

    const layers=withListeners.report.effects.layers;
    const petHitDamage=res=>res.report.deltas.find(d=>d.trackKey==='enemyHpDamage'&&d.timeMs>=8000)?.delta;
    // BeforeDamage(1) (skillTag=14) fires BEFORE damage calculation and increases the triggering pet hit's damage!
    expect(layers).toContainEqual(expect.objectContaining({
      kind:'native-owner-event-trigger',eventType:1,elementId:520201001,calculationPhase:'before-output',affectsTriggeringOutput:true,passed:true,
    }));
    expect(layers).toContainEqual(expect.objectContaining({
      kind:'native-property-layer-injection',elementId:520201004,applied:true,valueRaw:5000,
    }));
    expect(petHitDamage(withListeners)).toBeGreaterThan(petHitDamage(plain));
    // AfterDamage(2) fires on pet 500467's command skill hits
    expect(layers).toContainEqual(expect.objectContaining({
      kind:'native-owner-event-trigger',eventType:2,elementId:510160901,passed:true,
    }));
    expect(layers).toContainEqual(expect.objectContaining({
      kind:'native-property-layer-injection',elementId:510160902,applied:true,valueRaw:1000,
    }));
    // Native AfterCrit(25) passive 5101218 (510121801 -> 510121802) must NOT fire when pet hit is non-critical
    expect(layers.some(r=>r.elementId===510121801&&r.kind==='native-owner-event-trigger')).toBe(false);
    expect(layers.some(r=>r.elementId===510121802)).toBe(false);
  },60000);

  it('dispatches AfterCrit(25) for nativePetInstanceId only on critical normal hits and applies BeforeCriticalDamage buff to triggering hit',async()=>{
    const baseSource=JSON.parse(readFileSync('work/cn-open-beta-3217420/abyss-replay/pet-passives-batch/pet-source-500467.json','utf8'));
    const buildCritSource=()=>{
      const src=structuredClone(baseSource);
      const critProp=src.objects.find(o=>o.data?.fields?.elementConfigId===510121802);
      // Native 510121801 is eventType=25 (BeforeCriticalDamage); retarget 510121802 to CritDMG (attr 8, native +30% / 3000)
      // so firing before critical multiplier strictly increases that triggering critical hit's damage.
      critProp.data.fields.attributeID={enumType:'EBattlePropertyType',rawValue:8};
      critProp.data.fields.calculateType={enumType:'EPropertyCalculateType',rawValue:1};
      return src;
    };
    const runCrit=async({critical,withCritPassive=true})=>{
      vi.stubEnv('MODE','cn-boss-public-beta');
      vi.resetModules();
      try{
        const [{createCurrentCnPlanning,createCnPlanningActionDraft,resolveCnPlanningSource},{CN_PLANNING_REFERENCE_BASELINE:defaults},
          {createCnCharacterPlanningInput},{applyCnBossReleaseScope,withCnBossLoadoutReference},{prepareCnRuntimeDefinitions},{loadCnCharacterRuntimeSource},
          {createCnCombatTimelineAdapter:makeAdapter},{compileCnProject:compileProj}]=await Promise.all([
          import('../../domain/cnPlanningDraft'),
          import('../../domain/cnPlanningCalculation'),
          import('../../domain/cnCharacterPlanning'),
          import('../../domain/cnBossRelease'),
          import('../../domain/cnRuntimeDefinitions'),
          import('../../data/cnCharacterRuntimeSource'),
          import('../../simulation/mechanics/cnCombatTimelineAdapter'),
          import('../../simulation/compiler/compileCnProject'),
        ]);
        const planning=createCurrentCnPlanning(),{catalog}=resolveCnPlanningSource(planning);
        const characterId=199008,sourceSnapshotId=catalog.sourceSnapshotId;
        const heroSource=await loadCnCharacterRuntimeSource(characterId,sourceSnapshotId);
        const petSource=withCritPassive?buildCritSource():structuredClone(baseSource);
        const petDeployments=[{ownerActorId:`actor-${characterId}`,petId:500467,petLevel:34,initialSp:100,signatureLevel:1,
          combatAttributes:{1:340,3:75,5:6000,7:0,229:260,230:120}}];
        const petCommands=[{id:'command',ownerActorId:`actor-${characterId}`,timeMs:7900}];
        const options={
          actions:[createCnPlanningActionDraft({id:'E',catalog,characterId,skillId:19900812,startMs:6900})],
          planning,teamSlots:[{characterId}],
          baseline:{...defaults,nativePanel:true,initialEnergy:100,maxHp:10000000},observationMs:15000,
          petDeployments,petCommands,petCatalogue:[petSource.pet],
        };
        const raw=createCnCharacterPlanningInput(options,heroSource,withCnBossLoadoutReference(null,1),null);
        const scoped=prepareCnRuntimeDefinitions(applyCnBossReleaseScope(raw,{deployments:petDeployments,commands:petCommands,sources:[petSource]}));
        const compiled=compileProj(scoped.project,scoped.gameData);
        const binding=makeAdapter({scenario:compiled,contract:scoped.cnCombatContract});
        const petPacket=binding.packets.find(p=>p.damage&&p.sourceIdentity?.nativePetInstanceId==='pet:actor-199008:500467');
        expect(petPacket).toBeDefined();
        petPacket.damage.critical=critical;
        const snap=createThreeValueRuntimeStateSnapshots({
          scenario:compiled,
          appliedDeltas:[{
            id:`${petPacket.hitKey}:enemyHpDamage`,actionId:petPacket.actionId,actorId:petPacket.actorId,
            hitKey:petPacket.hitKey,timeMs:petPacket.timeMs,trackKey:'enemyHpDamage',delta:0,hpDelta:0,applied:true,
            mechanismContext:{action:{actionId:petPacket.actionId,actorId:petPacket.actorId,targetId:petPacket.targetId},
              hit:{hitKey:petPacket.hitKey,timeMs:petPacket.timeMs},
              ownership:{energyOwnerActorId:petPacket.actorId,targetEnemyId:petPacket.targetId}},
          }],
          threeValueMechanicsAdapterRegistry:binding.registry,
        });
        return {damage:snap.runtimeDeltas[0].delta,journal:binding.layerInjections.journal};
      }finally{
        vi.unstubAllEnvs();
        vi.resetModules();
      }
    };

    const nonCrit=await runCrit({critical:false,withCritPassive:true});
    const plainCrit=await runCrit({critical:true,withCritPassive:false});
    const buffedCrit=await runCrit({critical:true,withCritPassive:true});
    // Negative case: AfterCrit(25) must NEVER fire on non-critical pet hits
    expect(nonCrit.journal.some(r=>r.kind==='native-owner-event-trigger'&&r.eventType===25)).toBe(false);
    // Positive case: AfterCrit(25) fires BEFORE critical multiplier on critical pet hit and raises that hit's damage!
    expect(buffedCrit.journal).toContainEqual(expect.objectContaining({
      kind:'native-owner-event-trigger',eventType:25,elementId:510121801,passed:true,
    }));
    expect(buffedCrit.journal).toContainEqual(expect.objectContaining({
      kind:'native-property-layer-injection',elementId:510121802,applied:true,valueRaw:3000,
    }));
    expect(buffedCrit.damage).toBeGreaterThan(plainCrit.damage);
  },60000);
});
