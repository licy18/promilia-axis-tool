import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import abi from '../../data/generated/cn-character-sources/cnCharacterSource_107003.json';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import giselle from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import cold from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const sources=new Map([abi,aeniss,giselle,cold].map(raw=>[raw.bundle.hero.id,createImmutableRuntimeSource(raw,
 s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies])]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
const assertNativeLevelParameters=(source,packets,level)=>{
 for(const p of packets){
  const rows=p.sourceIdentity.overrideRowIds.map(id=>source.sourceTables.skillsub_ele_value.find(r=>r.id===id));
  expect(rows.length).toBeGreaterThan(0);expect(rows.every(Boolean)).toBe(true);
  for(const row of rows){
   expect(row.level).toBe(level);expect(row.elementId).toBe(p.sourceIdentity.elementConfigId);
   expect(row.skillId).toBe(p.sourceIdentity.skillId);
   for(const token of row.valueParam.split('|').filter(Boolean)){
    const [index,value]=token.split('#').map(Number);expect(p.damage.formulaParameters[index-1]).toBe(value);
   }
  }
 }
};
const cases=[
 {label:'abi-A3',id:107003,grade:3,root:2,targets:[10700310],inputs:[[10700312,0],[10700301,5400],[10700301,5980],[10700301,6560],[10700310,7080]],hold:500},
 {label:'aeniss-E',id:112002,grade:2,root:3,targets:[11200210,11200241],inputs:[[11200212,0],[11200210,940]],hold:600},
 {label:'giselle-E',id:112001,grade:1,root:4,targets:[11200110,11200141],inputs:[[11200112,0],[11200110,1480]],hold:600},
 {label:'giselle-Q',id:112001,grade:6,root:3,targets:[11200110,11200141],inputs:[[11200113,0],[11200110,4780]],hold:600},
];
for(const c of cases)for(const normalBase of [1,2])it(`binds ${c.label} conditional heavy to normal level ${normalBase+10} while the trigger owns level ${13-normalBase}`,()=>{
 const source=sources.get(c.id),normalId=c.id*100+1,hero=source.roster.characters.find(h=>h.characterId===c.id),
  skillBaseLevels=Object.fromEntries(hero.skillSystem.slice(0,4).map((id,i)=>[id,i===0?normalBase:3-normalBase]));
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:c.grade,
  characterLevel:100,talentRank:12,skillLevel:2,maxHp:1000000,skillBaseLevels,
  talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===c.id&&r.rank===12).rankBreakthroughItem.split('|').filter(Boolean).map(Number)};
 const actions=c.inputs.map(([skillId,startMs],i)=>({...createCnPlanningActionDraft({catalog,id:i===c.inputs.length-1?'H':`prefix-${i}`,characterId:c.id,skillId,startMs,
  ...(i===c.inputs.length-1?{chargeDurationMs:c.hold}:{})}),...(skillId===normalId?{normalInputMode:'tap'}:{})}));
 const options={planning,teamSlots:[{characterId:c.id}],observationMs:30000,baseline,actions};
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source));
 const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(run);
 const normalLevel=run.compilation.scenario.actors[0].nativeOwnedSkills.levels[normalId],
  adapter=createCnCombatTimelineAdapter({scenario:run.compilation.scenario,contract:run.compilation.input.cnCombatContract}),
  packets=adapter.packets.filter(p=>p.damage&&c.targets.includes(p.sourceIdentity.skillId)&&!p.hitKey.startsWith('cn-mark:'));
 const record={label:c.label,normalBase,sourceSnapshotId:source.sourceSnapshotId,options,normalLevel,owned:run.compilation.scenario.actors[0].nativeOwnedSkills.levels,
  mainSkillLifecycles:report.mainSkillLifecycles,chargingInputs:report.chargingInputs,totals:report.totals,deltas:report.deltas,
  packets:packets.map(p=>({hitKey:p.hitKey,actionId:p.actionId,sourceIdentity:p.sourceIdentity,damage:p.damage})),unhandled:report.unhandled};
 records.push(record);writeFileSync('work/cn-team-switch/conditional-heavy-level-current.json',JSON.stringify({records,wholeRosterAccepted:false},null,2)+'\n');
 expect(normalLevel).toBe(normalBase+10);expect(hero.skillSystem.slice(1,4).every(id=>record.owned[id]===13-normalBase)).toBe(true);
 expect(report.mainSkillLifecycles.find(l=>l.actionId==='H')).toMatchObject({controlId:c.id*100+10,formIndex:c.root});
 expect(packets.length).toBeGreaterThan(0);
 expect(packets.every(p=>p.sourceIdentity.skillLevel===normalLevel&&p.sourceIdentity.levelSourceSkillId===normalId)).toBe(true);
 assertNativeLevelParameters(source,packets,normalLevel);
 expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.actionEffects).toEqual([]);expect(report.unhandled.targetEffects).toEqual([]);
},90000);

it('keeps a returning Abi entry-heavy on her own normal level when the first party slot owns level 12',async()=>{
 const hero=sources.get(107003).roster.characters.find(h=>h.characterId===107003);
 const baselineFor=(id,normalBase,grade)=>({...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,
  characterLevel:100,talentRank:12,skillLevel:2,maxHp:1000000,
  skillBaseLevels:Object.fromEntries(sources.get(id).roster.characters.find(h=>h.characterId===id).skillSystem.slice(0,4).map((s,i)=>[s,i===0?normalBase:2])),
  talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===id&&r.rank===12).rankBreakthroughItem.split('|').filter(Boolean).map(Number)});
 const baseline=baselineFor(101003,2,0),options={planning,teamSlots:[{characterId:101003},{characterId:107003}],initialActorId:'actor-101003',
  observationMs:30000,baseline,baselinesByCharacter:{101003:baseline,107003:baselineFor(107003,1,6)},
  actions:[createCnPlanningSwitchDraft({catalog,id:'to-abi',actorCharacterId:101003,targetCharacterId:107003,startMs:0})]};
 const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)}),prefix=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options});
 expect(prefix.ok,prefix.error).toBe(true);expect(prefix.report.mainSkillLifecycles.some(l=>l.actionId==='to-abi:enter'&&l.skillId===10700321)).toBe(true);
 const window=prefix.report.inputControls.ignoreWindows.find(w=>w.actionId==='to-abi:enter'&&w.startFrame===0&&w.endFrame===76);
 expect(window).toBeDefined();expect(Number.isSafeInteger(window.endMs)).toBe(true);
 options.actions.push(createCnPlanningActionDraft({catalog,id:'H-entry',characterId:107003,skillId:10700310,startMs:window.endMs+20,chargeDurationMs:500}));
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,[sources.get(101003),sources.get(107003)]));
 const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(run),
  adapter=createCnCombatTimelineAdapter({scenario:run.compilation.scenario,contract:run.compilation.input.cnCombatContract}),
  packets=adapter.packets.filter(p=>p.damage&&p.sourceIdentity.skillId===10700310&&!p.hitKey.startsWith('cn-mark:')),
  owned=run.compilation.scenario.actors.find(a=>a.characterId===107003).nativeOwnedSkills.levels;
 const record={label:'abi-second-slot-entry',sourceSnapshotId:sources.get(107003).sourceSnapshotId,options,normalLevel:owned[10700301],owned,
  firstSlotLevel:run.compilation.scenario.actors[0].nativeOwnedSkills.levels[10100301],mainSkillLifecycles:report.mainSkillLifecycles,
  chargingInputs:report.chargingInputs,totals:report.totals,deltas:report.deltas,
  packets:packets.map(p=>({hitKey:p.hitKey,actionId:p.actionId,sourceIdentity:p.sourceIdentity,damage:p.damage})),unhandled:report.unhandled};
 records.push(record);writeFileSync('work/cn-team-switch/conditional-heavy-level-current.json',JSON.stringify({records,wholeRosterAccepted:false},null,2)+'\n');
 expect(record.firstSlotLevel).toBe(12);expect(owned[10700301]).toBe(11);expect(owned[10700321]).toBe(12);
 expect(report.mainSkillLifecycles.find(l=>l.actionId==='H-entry')).toMatchObject({controlId:10700310,formIndex:4});
 expect(packets.length).toBeGreaterThan(0);expect(packets.every(p=>p.sourceIdentity.skillLevel===11&&p.sourceIdentity.levelSourceSkillId===hero.skillSystem[0])).toBe(true);
 assertNativeLevelParameters(sources.get(107003),packets,11);
 expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.actionEffects).toEqual([]);expect(report.unhandled.targetEffects).toEqual([]);
},90000);
