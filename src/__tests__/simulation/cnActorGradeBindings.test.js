import {it,expect} from 'vitest';
import {compileCnActorGradeBindings} from '../../simulation/compiler/compileCnActorGradeBindings';

it('defaults to declared actor grades, binds native packets without mutating source and rejects conflicts',()=>{
  const scenario={actors:[{id:'a',cultivation:{grade:4}}]};
  const contract={actionLayerBindings:{objects:[]},targetInjections:{contextsByActor:{a:{damage:{attack:1000}}}},
    packets:[{actorId:'a',damage:{nativeFormula:{id:2}}}]};
  const result=compileCnActorGradeBindings({scenario,contract});
  expect(result.actionLayerBindings.gradeByActor).toEqual({a:4});
  expect(result.packets[0].damage.formulaContext).toEqual({selfActorId:'a',sourceActorId:'a',sourceHeroGrade:4});
  expect(result.targetInjections.contextsByActor.a.damage.formulaContext).toEqual(result.packets[0].damage.formulaContext);
  expect(contract.packets[0].damage.formulaContext).toBeUndefined();
  expect(compileCnActorGradeBindings({scenario,contract:result})).toEqual(result);
  const conflict=structuredClone(result);conflict.packets[0].damage.formulaContext.sourceHeroGrade=0;
  expect(()=>compileCnActorGradeBindings({scenario,contract:conflict})).toThrow('conflicts');
  conflict.packets[0].damage.formulaContext={selfActorId:'other'};
  expect(()=>compileCnActorGradeBindings({scenario,contract:conflict})).toThrow('self actor');
  expect(()=>compileCnActorGradeBindings({scenario:{actors:[...scenario.actors,{id:'missing'}]},contract})).toThrow('cultivation.grade');
  expect(compileCnActorGradeBindings({scenario:{actors:[{id:'a'}]},contract})).toBe(contract);
});
