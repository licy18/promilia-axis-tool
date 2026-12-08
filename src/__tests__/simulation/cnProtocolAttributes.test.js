import {it,expect} from 'vitest';
import cultivation from '../../../fixtures/client-intake/cn-xiaoyu-base-cultivation-2160028.json';
import hero from '../../../fixtures/client-intake/cn-xiaoyu-headless-source-2160028.json';
import {compileCnProtocolAttributes,compileCnClientAttributeModules} from '../../simulation/mechanics/cnProtocolAttributes';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

it('packs battle module attributes and skill mainAttr once, excluding element modules',()=>{
  const binding={kind:'cn-fight-attribute-modules',source:'explicit-protocol-test',modules:[
    {moduleType:0,subModules:[{id:0,attributes:[{attrId:1,attrVal:2000000},{attrId:1001,attrVal:1000},{attrId:2001,attrVal:50}],skills:[{skillId:1001,skillLv:1}]}]},
    {moduleType:7,subModules:[{id:0,attributes:[{attrId:1,attrVal:9000000}],skills:[]}]}]};
  const skillEntries=[{Id:1,skillEntryId:1001,skillLv:1,mainAttr:'2001#40'}];
  const result=compileCnProtocolAttributes({binding,battleInfo:cultivation.tables.battle_info,skillEntries});
  // 0.1 becomes 6553 / 65536 before multiplication, per native setters.
  expect(result.attributes.find(a=>a.id===1)).toMatchObject({baseValue:200,extraValue:90,effectiveValue:309.9981689453125});
  expect(result.journal.filter(j=>j.sourceKind==='skill-entry-main-attr')).toHaveLength(1);
  const catalog=structuredClone(cultivation);catalog.tables.skill_entry=skillEntries;
  const core=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6',build:'2160028',heroBundles:[hero],nativeCultivationCatalog:catalog}});
  const project={id:'protocol-test',name:'protocol-test',schemaVersion:1,time:{unit:'ms',fps:60,durationMs:1000},
    actors:[{id:'a',characterId:101010,level:50,cultivation:{grade:0},staticScope:'protocol-attributes',protocolAttributes:binding,
      initialEnergy:0,stats:{maxSp:100},baselineSource:'explicit-protocol-test'}],
    enemy:{id:'e',baselineSource:'test',stats:{maxHp:1000,maxToughness:1000,initialToughness:1000}},
    actions:[{id:'a1',type:'skill',actorId:'a',targetId:'e',skillId:10101001,skillLevel:1,startMs:0,durationMs:1000}]};
  const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',packets:[{
    hitKey:'hit',actorId:'a',actionId:'a1',targetId:'e',timeMs:100,sourceSequencePath:[0],sourceIdentity:{asset:'explicit-test-hit',localId:'0'},
    damage:{mode:'normal',attackSource:'protocol-attributes',attackRatioBasisPoints:10000,targetDefense:0,critical:false}}]};
  const run=core.simulate({project,cnCombatContract:contract});
  expect(run.trace.cnCombat.threeValue.snapshots.at(-1).after.enemyHp.currentValue).toBe(690);
  const report=createCnResultReport(run,'protocol-test');
  expect(report.protocolAttributes[0]).toMatchObject({actorId:'a',source:binding.source});
  expect(report.protocolAttributes[0].attributes.find(a=>a.id===1).effectiveValue).toBe(309.9981689453125);
  expect(result.attributes.find(a=>a.id===1001)).not.toHaveProperty('effectiveValue');
  expect(()=>core.simulate({project,cnCombatContract:{...contract,nativeEquipment:{}}})).toThrow('separately compiled equipment');
  expect(()=>compileCnProtocolAttributes({binding,battleInfo:cultivation.tables.battle_info})).toThrow('mainAttr source missing');
  const invalid=structuredClone(binding);invalid.modules[0].subModules[0].attributes[0].attrVal=Number.MAX_SAFE_INTEGER+1;
  expect(()=>compileCnProtocolAttributes({binding:invalid,battleInfo:cultivation.tables.battle_info,skillEntries})).toThrow('unsupported');
  const enriched=structuredClone(project);
  enriched.actors[0].protocolAttributes.modules[0].subModules[0].attributes.push({attrId:229,attrVal:400000},{attrId:230,attrVal:3750000});
  const overlimit=structuredClone(contract);
  overlimit.packets[0].damage={mode:'overlimit',attackSource:'protocol-attributes',masterySource:'protocol-attributes',
    targetDefense:0,attackRatioBasisPoints:4000,masteryCriticalChance:0,criticalRandom:1};
  overlimit.packets[0].weakness={breakValueSource:'protocol-attributes',weakBreakDamageRate:2500};
  const combined=core.simulate({project:enriched,cnCombatContract:overlimit});
  expect(combined.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([248]);
  expect(combined.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>d.delta)).toEqual([94]);
  expect(()=>core.simulate({project,cnCombatContract:overlimit})).toThrow('attribute is unresolved');
  overlimit.packets[0].damage.mastery=0;
  expect(()=>core.simulate({project:enriched,cnCombatContract:overlimit})).toThrow('without manual mastery');
  enriched.actors[0].protocolAttributes.modules[0].subModules[0].attributes.push({attrId:7,attrVal:500},{attrId:8,attrVal:15001});
  const critical=structuredClone(contract);
  delete critical.packets[0].damage.critical;
  Object.assign(critical.packets[0].damage,{criticalStatsSource:'protocol-attributes',criticalRandom:0.0499});
  const criticalRun=core.simulate({project:enriched,cnCombatContract:critical});
  expect(criticalRun.trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage').delta).toBe(465);
  expect(createCnResultReport(criticalRun,'critical-test').protocolAttributes[0].attributes.find(a=>a.id===8).effectiveValue).toBe(1.500091552734375);
  critical.packets[0].damage.criticalRandom=0.05;
  expect(core.simulate({project:enriched,cnCombatContract:critical}).trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage').delta).toBe(310);
  expect(()=>core.simulate({project,cnCombatContract:critical})).toThrow('attribute is unresolved');
  critical.packets[0].damage.criticalDamage=1.5;
  expect(()=>core.simulate({project:enriched,cnCombatContract:critical})).toThrow('without manual critical values');
});

it('merges grouped attributes across modules without adding earlier aggregates twice',()=>{
  const binding={kind:'cn-fight-attribute-modules',source:'explicit-cross-module-test',modules:[
    {moduleType:1,subModules:[{id:0,attributes:[{attrId:1001,attrVal:1000},{attrId:2001,attrVal:10}],skills:[]}]},
    {moduleType:0,subModules:[{id:0,attributes:[{attrId:1,attrVal:1000000},{attrId:1001,attrVal:2000},{attrId:2001,attrVal:20}],skills:[]}]}]};
  const result=compileCnProtocolAttributes({binding,battleInfo:cultivation.tables.battle_info});
  expect(result.attributes.find(a=>a.id===1)).toMatchObject({baseValue:100,extraValue:30,effectiveValue:159.998779296875});
  expect(result.journal).toHaveLength(5);
});

it('keeps client float32 quality values distinct from protocol integers in the same bucket reducer',()=>{
  const binding={kind:'cn-client-attribute-modules',source:'current-client-quality-test',modules:[
    {moduleType:0,subModules:[{id:0,attributes:[{attrId:1,attrVal:100},{attrId:229,attrVal:279}],skills:[]}]},
    {moduleType:2,subModules:[{id:0,attributes:[{attrId:1,attrVal:Math.fround(13*1.6)},
      {attrId:1001,attrVal:1000},{attrId:2001,attrVal:Math.fround(7*1.6)},{attrId:21,attrVal:300}],skills:[]}]}]};
  const result=compileCnClientAttributeModules({binding,battleInfo:cultivation.tables.battle_info});
  expect(result.attributes.find(a=>a.id===1)).toMatchObject({baseValue:Math.fround(120.8),extraValue:Math.fround(11.2)});
  expect(result.attributes.find(a=>a.id===1).effectiveValue).toBeCloseTo(144.07888,4);
  expect(result.attributes.find(a=>a.id===229).effectiveValue).toBe(279);
  expect(result.attributes.find(a=>a.id===21).effectiveValue).toBe(300);
  expect(result.journal.every(j=>j.units==='client-raw')).toBe(true);
  const wire=structuredClone(binding);wire.kind='cn-fight-attribute-modules';
  expect(()=>compileCnProtocolAttributes({binding:wire,battleInfo:cultivation.tables.battle_info})).toThrow('unsupported');
});
