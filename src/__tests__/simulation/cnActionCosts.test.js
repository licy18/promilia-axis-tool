import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-headless-source-2160028.json';
import qSource from '../../../fixtures/client-intake/cn-xiaoyu-q-hit-windows-2160028.json';
import damageSource from '../../../fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json';
import passive from '../../../fixtures/client-intake/cn-xiaoyu-atk-passive-2160028.json';
import bond from '../../../fixtures/client-intake/cn-xiaoyu-bond-skill-indices-2160028.json';
import tagLeaves from '../../../fixtures/client-intake/cn-common-mark-tag-leaves-2160028.json';
import layers from '../../../fixtures/client-intake/cn-xiaoyu-layer-injections-2160028.json';
import currentSource from '../../../fixtures/client-intake/cn-xiaoyu-current-source-2243147.json';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

describe('CN source-base action costs',()=>{
  it('deducts Q source cost once and rejects insufficient live SP',()=>{
    const core=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',rulesetId:source.rulesetId,build:source.build,heroBundles:[source]}});
    const project={schemaVersion:1,id:'cost',name:'source cost',time:{unit:'ms',fps:60,durationMs:1000},
      actors:[{id:'a',characterId:101010,level:50,initialEnergy:100,stats:{maxSp:100},baselineSource:'explicit-test'}],
      enemy:{id:'e',baselineSource:'explicit-test',stats:{maxHp:10000,maxToughness:1000,initialToughness:1000}},
      actions:[{id:'q',type:'skill',actorId:'a',targetId:'e',skillId:10101013,skillLevel:1,startMs:100,durationMs:800}]};
    const contract={rulesetId:source.rulesetId,build:source.build,shieldPolicy:'none',scheduling:'native-packets',packets:[],actionCosts:{policy:'source-base-sp-cost'}};
    const run=core.simulate({project,cnCombatContract:contract});
    const state=run.trace.cnCombat.threeValue;
    expect(state.runtimeDeltas.filter(d=>d.trackKey==='selfEnergyChange').map(d=>d.delta)).toEqual([-100]);
    expect(state.snapshots.at(-1).after.selfEnergy.currentValue).toBe(0);
    const fullProject=structuredClone(project);fullProject.time.durationMs=6000;fullProject.actions[0].durationMs=5500;
    const fullContract={...contract,nativeSkillBindings:{catalog:qSource.skillCatalog,levelSource:'scenario-actions'},
      actionLayerBindings:{catalog:qSource.catalog,objects:qSource.objects,formulas:[]},
      automaticActionPrograms:{build:'2160028',scenePolicy:'stationary-single-target-assumed-hit',stepMs:20,
        templates:[{ownerKey:'hero:101010',skillId:10101013,program:qSource.catalog.programs[0],selectedOrdinals:qSource.selectedOrdinals,
          initialOwnClockByOrdinal:Object.fromEntries(qSource.selectedOrdinals.map(i=>[i,-1])),
          recoveryIdsBySource:Object.fromEntries(qSource.objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,'7013']))}]},
      targetInjections:{objects:qSource.objects,formulas:[damageSource.formulaProgram],events:[],contextsByActor:{a:{
        damage:{attack:1000,attackerLevel:50,targetDefense:0,critical:false,formulaContext:{selfActorId:'a',sourceActorId:'a',sourceHeroGrade:0}},
        weakness:{breakValue:375},energy:{},lockGetTimerSeconds:0}}}};
    const full=core.simulate({project:fullProject,cnCombatContract:fullContract});
    const currentCore=createCanonicalHeadlessCombatCore({gameData:{kind:'cn-headless-source',rulesetId:source.rulesetId,build:source.build,
      heroBundles:[currentSource.heroBundle],sourceSnapshot:currentSource.sourceSnapshot}});
    const currentRun=currentCore.simulate({project:fullProject,cnCombatContract:fullContract});
    expect(currentRun.trace.cnCombat.threeValue).toEqual(full.trace.cnCombat.threeValue);
    expect(currentRun.trace.cnCombat.identity).toMatchObject({dataBuild:'2243147',mechanicsBuild:'2160028',packageBuilds:{default_package:'2230156'}});
    expect(currentRun.compilation.scenario.actors[0].source.dataBuild).toBe('2243147');
    expect(currentCore.catalog().sourceSnapshot.id).toBe('cn-pc-2243147-xiaoyu');
    expect(()=>currentCore.simulate({project:fullProject,cnCombatContract:{...fullContract,sourceSnapshotId:'different-source'}})).toThrow('source snapshot');
    expect(full.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(12);
    expect(full.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0)).toBe(7600);
    expect(full.trace.cnCombat.cnUnhandledActionEffects.filter(e=>e.type==='ConfigTConsumePackElementParams')).toHaveLength(6);
    const buffedContract=structuredClone(fullContract);
    const buffInstruction=buffedContract.automaticActionPrograms.templates[0].program.instructions.find(i=>i.ownElements?.some(e=>e.elementId===101010207));
    buffedContract.automaticActionPrograms.templates[0].selectedOrdinals.push(buffInstruction.ordinal);
    // Q's same instruction also references the grade-four light grant; keep it
    // explicitly unhandled until that effect's trigger chain is supported.
    const gradeFourRef=buffInstruction.ownElements.find(e=>e.elementId===101010221);
    buffedContract.actionLayerBindings.objects.push(passive.object,...passive.companions);
    buffedContract.actionLayerBindings.formulas=[passive.formula];
    buffedContract.actionLayerBindings.gradeByActor={a:0};
    buffedContract.automaticActorProperties=true;
    const buffProject=structuredClone(fullProject);buffProject.time.durationMs=10000;
    const buffed=core.simulate({project:buffProject,cnCombatContract:buffedContract});
    expect(buffed.trace.cnCombat.cnActorPropertyEffects).toMatchObject([{valueRaw:400,grade:0}]);
    expect(buffed.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0)).toBe(7904);
    expect(buffed.trace.cnCombat.cnUnhandledActionEffects.some(e=>e.sourceKey===gradeFourRef.sourceKey)).toBe(true);
    const passiveTime=buffed.trace.cnCombat.cnActorPropertyEffects[0].timeMs;
    const at=time=>resolveActiveEffectsAt(buffed.simulation.effectTimeline,time,{targetKind:'actor',targetId:'a',calculatorOnly:true})
      .filter(e=>e.effectId.startsWith('cn-actor-property:'));
    expect(at(passiveTime+7999)).toHaveLength(1);
    expect(at(passiveTime+8001)).toHaveLength(0);
    const bondContract=structuredClone(fullContract),bondProject=structuredClone(fullProject);
    bondProject.time.durationMs=20000;
    const bondInstruction=bondContract.automaticActionPrograms.templates[0].program.instructions.find(i=>i.ownElements?.some(e=>e.elementId===101010129));
    bondContract.automaticActionPrograms.templates[0].selectedOrdinals.push(bondInstruction.ordinal);
    bondContract.actionLayerBindings.objects.push(...bond.objects);
    bondContract.actionLayerBindings.skillAvailabilityByActor={a:{10101010:true,10101001:true,10101042:true}};
    bondContract.automaticBuffSkillIndices=true;
    const bonded=core.simulate({project:bondProject,cnCombatContract:bondContract});
    expect(bonded.trace.cnCombat.cnSkillIndices.filter(e=>e.operation==='apply').map(e=>e.index)).toEqual([2,1,1]);
    expect(bonded.trace.cnCombat.cnSkillIndices.filter(e=>e.operation==='remove-source').map(e=>e.index)).toEqual([0,0,0]);
    expect(bonded.trace.cnCombat.cnBuffSkillIndices.unhandled).toHaveLength(5);
    const bondStart=bonded.trace.cnCombat.cnBuffSkillIndices.journal.find(e=>e.operation==='apply-partial').timeMs;
    const immuneContract=structuredClone(bondContract);
    immuneContract.layerInjections=[bondStart-1,bondStart+1,bondStart+10000].map((timeMs,i)=>({id:`counter-${i}`,build:'2160028',actorId:'a',actionId:'q',
      timeMs,sourceSequencePath:[30,i],element:layers.objects.find(o=>o.data.fields.elementConfigId===101010189),
      targets:[layers.objects.find(o=>o.data.fields.elementConfigId===101010115)],formulas:layers.formulas,selfHeroGrade:0,randomSample:5000}));
    const immuneRun=core.simulate({project:bondProject,cnCombatContract:immuneContract});
    const counters=t=>resolveActiveEffectsAt(immuneRun.simulation.effectTimeline,t,{targetKind:'actor',targetId:'a',calculatorOnly:true})
      .filter(e=>e.effectId.startsWith('cn-native-counter:')).reduce((n,e)=>n+e.stacks,0);
    expect(counters(bondStart+2)).toBe(5);
    expect(counters(bondStart+10001)).toBe(10);
    const periodicContract=structuredClone(bondContract);
    periodicContract.actionLayerBindings.gradeByActor={a:4};
    periodicContract.actionLayerBindings.formulas=bond.formulas;
    const bondId=bonded.trace.cnCombat.cnBuffSkillIndices.journal.find(e=>e.operation==='apply-partial').id;
    const windContract=structuredClone(bondContract);
    windContract.automaticWindMarks={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,
      admissionById:{[`${bondId}:persistent-mark:0`]:true,[`${bondId}:persistent-mark:1`]:true}};
    const windRun=core.simulate({project:bondProject,cnCombatContract:windContract});
    expect(windRun.trace.cnCombat.cnBuffSkillIndices.commonMarkGains).toHaveLength(2);
    const windEffects=resolveActiveEffectsAt(windRun.simulation.effectTimeline,bondStart+10001,{targetKind:'actor',targetId:'a',calculatorOnly:true})
      .filter(e=>e.effectId==='cn-mark:wind:holding');
    expect(windEffects).toHaveLength(1);
    expect(windEffects[0].modifiers.find(m=>m.attributeId===105).valueRaw).toBe(80);
    periodicContract.bondTimers={policy:'explicit-native-updates',updatesByApplication:{[bondId]:[
      {timeMs:bondStart+1,elapsedRawQ16:'1',sourceSequencePath:[20,1]},
      {timeMs:bondStart+1001,elapsedRawQ16:'65537',sourceSequencePath:[20,2]},
      {timeMs:bondStart+10000,elapsedRawQ16:'655360',sourceSequencePath:[20,3]}]}};
    const periodicRun=core.simulate({project:bondProject,cnCombatContract:periodicContract});
    const sp=periodicRun.trace.cnCombat.threeValue;
    expect(sp.runtimeDeltas.filter(d=>d.trackKey==='selfEnergyChange'&&d.delta===3).map(d=>d.timeMs)).toEqual([bondStart+1,bondStart+1001]);
    expect(sp.snapshots.at(-1).after.selfEnergy.currentValue).toBe(6);
    const automaticContract=structuredClone(periodicContract);
    automaticContract.bondTimers={policy:'stationary-unscaled-reference',stepMs:20};
    const automatic=core.simulate({project:bondProject,cnCombatContract:automaticContract}).trace.cnCombat;
    expect(automatic.cnBuffSkillIndices.packets).toHaveLength(10);
    expect(automatic.threeValue.snapshots.at(-1).after.selfEnergy.currentValue).toBe(30);
    const cappedContract=structuredClone(periodicContract);
    cappedContract.packets.push({hitKey:'explicit-near-cap',actorId:'a',actionId:'q',targetId:'e',timeMs:bondStart,
      sourceSequencePath:[19],sourceIdentity:{asset:'test-recharge',localId:'0'},energy:{mode:'direct',amount:99,enhanceable:false}});
    const capped=core.simulate({project:bondProject,cnCombatContract:cappedContract}).trace.cnCombat.threeValue;
    expect(capped.snapshots.at(-1).after.selfEnergy.currentValue).toBe(100);
    expect([bondStart+1,bondStart+1001].map(t=>{
      const s=capped.snapshots.find(s=>s.timeMs===t);
      return s.after.selfEnergy.currentValue-s.before.selfEnergy.currentValue;
    })).toEqual([1,0]);
    const masteryProject=structuredClone(bondProject);masteryProject.enemy.stats.maxHp=100000;
    const masteryContract=structuredClone(bondContract);
    const sampleTimes=[bondStart-1,bondStart+1,bondStart+10001];
    masteryContract.packets=sampleTimes.map((timeMs,i)=>({hitKey:`mastery-probe:${i}`,timeMs,sourceSequencePath:[10,i],actorId:'a',actionId:'q',targetId:'e',
      sourceIdentity:{asset:'explicit-overlimit-probe',localId:String(i)},damage:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,
        attackRatioBasisPoints:4000,mastery:400,masteryCriticalChance:0,criticalRandom:1}}));
    const masteryRun=core.simulate({project:masteryProject,cnCombatContract:masteryContract});
    expect(sampleTimes.map(t=>masteryRun.trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage'&&d.timeMs===t).delta)).toEqual([4400,5400,4400]);
    masteryContract.actionLayerBindings.gradeByActor={a:1};
    masteryContract.actionLayerBindings.formulas=bond.formulas;
    const gradeOneBond=core.simulate({project:masteryProject,cnCombatContract:masteryContract});
    expect(sampleTimes.map(t=>gradeOneBond.trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage'&&d.timeMs===t).delta)).toEqual([4400,6480,4400]);
    const gradeSixContract=structuredClone(masteryContract);
    gradeSixContract.actionLayerBindings.gradeByActor={a:6};
    gradeSixContract.targetInjections.propertyTagSource='element-types';
    gradeSixContract.packets.forEach(p=>{p.damage.propertyTags=[307];});
    const gradeSix=core.simulate({project:masteryProject,cnCombatContract:gradeSixContract});
    expect(sampleTimes.map(t=>gradeSix.trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage'&&d.timeMs===t).delta)).toEqual([4400,8100,4400]);
    const taggedConsumption=structuredClone(gradeSixContract);
    taggedConsumption.markPropertyTags={source:'element-types',objects:tagLeaves.objects};
    taggedConsumption.markConsumptions=[{id:'source-tag-wind',element:'wind',count:1,timeMs:sampleTimes[1]+1,actorId:'a',actionId:'q',
      sourceSequencePath:[11],sourceIdentity:{asset:'explicit-consumption-probe',localId:'0'},
      damage:{mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:0,mastery:400,masteryCriticalChance:0,criticalRandom:1}}];
    const autoTagged=core.simulate({project:masteryProject,cnCombatContract:taggedConsumption});
    expect(autoTagged.trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage'&&d.timeMs===sampleTimes[1]+1).delta).toBe(8100);
    taggedConsumption.targetInjections.contextsByActor.a.damage.propertyTags=[303];
    expect(()=>core.simulate({project:masteryProject,cnCombatContract:taggedConsumption})).toThrow('without manual tags');
    gradeSixContract.packets[1].damage.propertyTags=[303];
    gradeSixContract.packets[1].damage.mode='normal';gradeSixContract.packets[1].damage.critical=false;
    gradeSixContract.packets[1].sourceIdentity.asset='explicit-normal-probe';
    const untagged=core.simulate({project:masteryProject,cnCombatContract:gradeSixContract});
    expect(untagged.trace.cnCombat.threeValue.runtimeDeltas.find(d=>d.trackKey==='enemyHpDamage'&&d.timeMs===sampleTimes[1]).delta).toBe(480);
    buffedContract.actionLayerBindings.gradeByActor.a=2;
    buffedContract.targetInjections.contextsByActor.a.damage.formulaContext.sourceHeroGrade=2;
    const gradeTwo=core.simulate({project:fullProject,cnCombatContract:buffedContract});
    expect(gradeTwo.trace.cnCombat.cnActorPropertyEffects).toMatchObject([{valueRaw:1200,grade:2}]);
    expect(gradeTwo.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0)).toBe(8512);
    fullProject.enemy.stats.maxHp=100000;fullProject.actions[0].skillLevel=12;
    const upgraded=core.simulate({project:fullProject,cnCombatContract:fullContract});
    expect(upgraded.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0)).toBe(15960);
    fullProject.actors[0].initialEnergy=99;
    expect(()=>core.simulate({project:fullProject,cnCombatContract:fullContract})).toThrow('insufficient SP');
    project.actors[0].initialEnergy=99;
    expect(()=>core.simulate({project,cnCombatContract:contract})).toThrow('insufficient SP');
    // A prior explicitly sourced recovery must be visible to the cost check.
    contract.packets=[{hitKey:'prior-recovery',actorId:'a',actionId:'q',targetId:'e',timeMs:50,sourceSequencePath:[0],
      sourceIdentity:{asset:'explicit-test-recovery',localId:'0'},energy:{mode:'direct',amount:1,enhanceable:false}}];
    expect(core.simulate({project,cnCombatContract:contract}).trace.cnCombat.threeValue.snapshots.at(-1).after.selfEnergy.currentValue).toBe(0);
    delete contract.actionCosts;
    expect(core.validate({project,cnCombatContract:contract}).valid).toBe(false);
  });
});
