import {it,expect} from 'vitest';
import {projectCnPlanningDragDisplay} from '../../features/workbench/cnPlanningDragDisplay';
const base=[{id:'E',actorId:'a',startMs:0,durationMs:20,displayNaturalDurationMs:4620,timing:{status:'computed'}},
  {id:'Q',actorId:'a',startMs:20,durationMs:7800,displayNaturalDurationMs:7800,timing:{status:'computed'}}];
it('follows the current input edge immediately while preserving confirmed durations and the natural end gap',()=>{
  for(const startMs of [20,220,1400,4500,5000]){
    const input=[base[0],{...base[1],startMs}],view=projectCnPlanningDragDisplay(input);
    expect(view[0].displayDurationMs).toBe(Math.min(4620,startMs));expect(view[0].durationMs).toBe(20);
    expect(view[0].displayTimingPending).toBe(true);expect(input[0]).not.toHaveProperty('displayDurationMs');
  }
});
it('does not invent natural durations, handles order changes and keeps actors separate',()=>{
  const view=projectCnPlanningDragDisplay([{...base[0],startMs:1000,displayNaturalDurationMs:null},
    {...base[1],startMs:0},{...base[0],id:'other',actorId:'b',startMs:10}]);
  expect(view.map(a=>a.displayDurationMs)).toEqual([20,1000,4620]);
});

it('compresses each Pet lane independently of the owning Hero lane',()=>{
  const view=projectCnPlanningDragDisplay([base[0],{id:'follow',actorId:'a',type:'kiboEvent',startMs:200,durationMs:900},
    {id:'command',actorId:'a',type:'kiboEvent',startMs:500,durationMs:2000},{...base[1],startMs:3000}]);
  expect(view.map(action=>action.displayDurationMs)).toEqual([3000,300,2000,7800]);
});
