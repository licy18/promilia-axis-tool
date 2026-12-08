import {it,expect} from 'vitest';
import hero from '../../../fixtures/client-intake/cn-xiaoyu-headless-source-2160028.json';
import cultivation from '../../../fixtures/client-intake/cn-xiaoyu-base-cultivation-2160028.json';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {compileVerifiedStaticActorProperties} from '../../simulation/mechanics/verifiedCombatStaticProperties';

it('uses all current level rows and keeps rank limits distinct from the base curve',()=>{
  expect(cultivation.tables.template_hero.map(r=>r.level)).toEqual(Array.from({length:100},(_,i)=>i+1));
  expect(cultivation.tables.hero_rank.map(r=>r.rankLevelLimit)).toEqual([50,60,70,80,90,100]);
  const compile=(level,rank)=>compileVerifiedStaticActorProperties({actor:{characterId:101010,level,cultivation:{rank,grade:0,breakLevel:0}},
    mechanicsPackage:{rulesetId:'cn-pc-0.3.0.6',nativeCultivationCatalog:cultivation}});
  expect(compile(50,0).selectionValid).toBe(true);
  expect(compile(51,0).selectionValid).toBe(false);
  expect(compile(100,5).selectionValid).toBe(true);
  expect(compile(101,5).selectionValid).toBe(false);
  const highest=cultivation.tables.template_hero.find(r=>r.level===100);
  expect(highest.baseAttribute).toBe(1006095);
  expect(compile(100,5).staticComponents.find(c=>c.kind==='native-actor-base').sources).toContain('template_value:1006095');
  expect(compile(100,5).complete).toBe(false);
  const core=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6',build:'2160028',heroBundles:[hero],nativeCultivationCatalog:cultivation}});
  const selection=core.catalog().characters[0].cultivation;
  expect(selection.levels).toHaveLength(100);
  expect(selection.rankLevelLimits.map(r=>r.maximumLevel)).toEqual([50,60,70,80,90,100]);
  expect(selection.runtimeReady).toBe(false);
});

it.each([[1,30],[50,680]])('binds current mastery and break value from level %i actor base', (level,damage)=>{
  const core=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6',build:'2160028',heroBundles:[hero],nativeCultivationCatalog:cultivation}});
  const project={id:'base-values',name:'native base',schemaVersion:1,time:{unit:'ms',fps:60,durationMs:1000},
    actors:[{id:'a',characterId:101010,level,staticScope:'native-actor-base',cultivation:{rank:0,grade:0,breakLevel:0},
      initialEnergy:0,stats:{maxSp:100},baselineSource:'explicit-energy'}],
    enemy:{id:'e',baselineSource:'explicit-test',stats:{maxHp:10000,maxToughness:1000,initialToughness:1000}},
    actions:[{id:'normal',type:'skill',actorId:'a',targetId:'e',skillId:10101001,skillLevel:1,startMs:0,durationMs:1000}]};
  const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets:[{
    hitKey:'attribute-probe',actorId:'a',actionId:'normal',targetId:'e',timeMs:100,sourceSequencePath:[0],sourceIdentity:{asset:'explicit-formula-probe',localId:'0'},
    damage:{mode:'overlimit',attackSource:'native-actor-base',masterySource:'native-actor-base',targetDefense:0,attackRatioBasisPoints:4000,masteryCriticalChance:0,criticalRandom:1},
    weakness:{breakValueSource:'native-actor-base',weakBreakDamageRate:2500}}]};
  const run=core.simulate({project,cnCombatContract:contract});
  expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([damage]);
  expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>d.delta)).toEqual([94]);
  expect(contract.packets[0].damage.mastery).toBeUndefined();
  const ordinary=structuredClone(contract);
  delete ordinary.packets[0].damage.masterySource;
  Object.assign(ordinary.packets[0].damage,{mode:'normal',criticalStatsSource:'native-actor-base',criticalRandom:0.049});
  const critical=core.simulate({project,cnCombatContract:ordinary});
  expect(critical.trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage').delta).toBe(level===1?33:201);
  ordinary.packets[0].damage.criticalRandom=0.05;
  expect(core.simulate({project,cnCombatContract:ordinary}).trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage').delta).toBe(level===1?22:134);
  ordinary.packets[0].damage.critical=true;
  expect(()=>core.simulate({project,cnCombatContract:ordinary})).toThrow('without manual critical values');
  contract.packets[0].weakness.breakValue=375;
  expect(()=>core.simulate({project,cnCombatContract:contract})).toThrow('mix manual break value');
  delete contract.packets[0].weakness.breakValue;contract.packets[0].damage.mastery=0;
  expect(()=>core.simulate({project,cnCombatContract:contract})).toThrow('without manual mastery');
});
