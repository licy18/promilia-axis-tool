import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';

it('continues a full normal chain after the grade-six Q pillar finishes naturally',async()=>{
    const sources=new Map([108002,107002].map(id=>{
      const raw=JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
      return[id,createImmutableRuntimeSource(raw,value=>[value.bundle,value.programs,value.objects,value.formulas,value.bulletGraph,
        value.sourceTables,value.roster,value.summonSource,value.gradeSource,value.runtimeElementDependencies,value.actionPresentations])];
    }));
    const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
    const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
    const options={planning,observationMs:60000,teamSlots:[{characterId:108002},{characterId:107002}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6},
      actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId:108002,skillId:10800213,startMs:0})]};
    let current=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(current.ok,current.error).toBe(true);
    const batches=[],definition=catalog.characters.find(hero=>hero.characterId===108002).normalChain;
    for(let cycle=1;cycle<=2;cycle++){
      const startMs=suggestCnPlanningAppendStart({actions:options.actions,
        projectedActions:projectCnPlanningTimeline({planning,actions:options.actions,report:current.report,current:true}),skillId:10800201,
        cooldownReadiness:current.report.cooldownReadiness});
      current=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,
        normalChain:{characterId:108002,startMs,ids:Array.from({length:definition.maxInputs},(_,index)=>`C${cycle}-A${index+1}`)}}});
      expect(current.ok,current.error).toBe(true);
      batches.push(current.report.normalChainPlan.actions);options.actions.push(...batches.at(-1));
    }
    const display=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(display.ok,display.error).toBe(true);
    const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
    const actual=batches.map(batch=>full.report.actions.filter(action=>batch.some(input=>input.id===action.id)).map(action=>action.skillId));
    expect(actual).toEqual([[10800242],[10800201,10800202,10800203]]);
    expect(full.report.pendingDamageActions).toEqual([]);
    const normalIds=new Set(batches.flat().map(action=>action.id));
    const completions=full.report.actionCompletions.filter(action=>normalIds.has(action.actionId));expect(completions).toHaveLength(4);
    expect(completions.every(action=>action.observedHitCount>0&&action.missingHitKeys.length===0&&
      ['natural-end','complete-follow-through'].includes(action.status))).toBe(true);
    const stops=full.report.effects.layers.filter(event=>event.kind==='native-owner-after-skill-event'&&normalIds.has(event.actionId));
    writeFileSync('work/cn-team-switch/luluka-Q-repeat-slot-proof.json',JSON.stringify({batches,actual,lives:full.report.mainSkillLifecycles,
      completions,stops,totals:full.report.totals,wholeCharacterAccepted:false},null,2)+'\n');
    expect(stops.find(event=>event.actionId==='C1-A1')).toMatchObject({skillId:10800242,skillSlot:1});
    expect(stops.find(event=>event.actionId==='C2-A1')).toMatchObject({skillId:10800201,skillSlot:1});
    expect(stops.find(event=>event.actionId==='C2-A2')).toMatchObject({skillId:10800202,skillSlot:0});
    expect(stops.find(event=>event.actionId==='C2-A3')).toMatchObject({skillId:10800203,skillSlot:0});
},120000);
