import {it,expect} from 'vitest';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import lily from '../../data/generated/cn-character-sources/cnCharacterSource_102001.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

it('executes the actual V2 and Stack skills through the original Worker and exposes shared mark receipts',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=new Map([han,aeniss,lily].map(source=>[source.bundle.hero.id,createImmutableRuntimeSource(source,
    data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster])]));
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
  for(const [characterId,skillId]of [[101003,10100312],[112002,11200213],[102001,10200113]]){
    const result=await runtime({id:`${characterId}-source`,kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,
      actions:[createCnPlanningActionDraft({catalog,id:'source',characterId,skillId,startMs:0})],teamSlots:[{characterId}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100}}});
    expect(result.error).toBeUndefined();expect(result.ok).toBe(true);expect(result.report.totals.enemyHpDamage).toBeGreaterThan(0);
    expect(result.report.wholeCharacterAccepted).toBe(false);
    if(characterId===102001){
      expect(result.report.effects.layers.some(event=>event.kind==='native-stack-layer-injection')).toBe(true);
      expect(result.report.effects.wind.some(event=>event.kind==='gain'&&event.after>event.before&&event.storageScope==='team')).toBe(true);
    }
  }
},20000);
