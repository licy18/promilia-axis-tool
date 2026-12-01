import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

function run(size,neutral=false){
 const raw=neutral?structuredClone(source):source;
 if(neutral)raw.objects.find(n=>n.data.fields.elementConfigId===108002054).data.fields.fxElementType.rawValue=99;
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const options={planning,teamSlots:(size===1?[108002]:[108002,101008,107002]).map(characterId=>({characterId})),
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100},observationMs:12000,
  actions:[createCnPlanningActionDraft({catalog,id:'H',characterId:108002,skillId:10800210,startMs:0})]};
 const input=applyCnBossReleaseScope(size===1?createCnCharacterPlanningInput(options,raw):createCnTeamPlanningInput(options,[raw,pepe,misa]));
 return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it.each([1,3])('records each real AllHero camera executor in a %i-member local party without numerical effects',size=>{
 const actual=run(size),neutral=run(size,true),fx=actual.effects.layers.filter(e=>e.kind==='native-presentation-source'&&e.elementId===108002054);
 const party=fx.filter(e=>e.receiverPolicy==='source-direct-own-all-heroes-reference');
 writeFileSync(`work/cn-team-switch/all-hero-camera-${size}-proof.json`,JSON.stringify({fx,totals:actual.totals,neutralTotals:neutral.totals,
  unhandled:actual.unhandled.actionEffects,wholeCharacterAccepted:actual.wholeCharacterAccepted},null,2)+'\n');
 expect(party.map(e=>e.targetEntityId)).toEqual((size===1?[108002]:[108002,101008,107002]).map(id=>'actor-'+id));
 expect(party.every(e=>e.actorId==='actor-108002'&&e.sourceEntityId==='actor-108002'&&e.executorEntityId===e.targetEntityId&&e.admitted)).toBe(true);
 expect(fx).toHaveLength(size+1);expect(fx.every(e=>e.presentationRendered===false&&e.numericalSideEffects===false)).toBe(true);
 expect(actual.unhandled.actionEffects.some(e=>e.sourceKey?.includes('ast_108002054'))).toBe(false);
 expect(neutral.unhandled.actionEffects.some(e=>e.reason==='source-all-hero-own-payload-unimplemented')).toBe(true);
 expect(actual.totals).toEqual(neutral.totals);expect(actual.deltas).toEqual(neutral.deltas);
 expect(actual.mainSkillLifecycles).toEqual(neutral.mainSkillLifecycles);
 expect(parseCnHeadlessReport(actual)===actual).toBe(true);expect(actual.wholeCharacterAccepted).toBe(false);
},60000);
