import {it,expect} from 'vitest';
import {createCurrentCnPlanning,createCnPlanningActionDraft,normalizeCnPlanning,CN_PLANNING_MODE} from '../../domain/cnPlanningDraft';
import {CN_2302423_PLANNING_CATALOG} from '../../data/cnCurrentPlanningCatalog';
import {normalizeCnPlanningSwitchPlan,inspectCnPlanningSwitchPlan} from '../../domain/cnPlanningPlayerSwitches';
const planning=createCurrentCnPlanning();
const actions=()=>[[10101021,0],[10101012,2500],[10101021,5000]].map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:`a${i}`,skillId,startMs}));
const plan=()=>normalizeCnPlanningSwitchPlan({enabled:true,initialControlled:'external',externalCharacterId:101003,exits:[{id:'cut',timeMs:2600}]},{planning,actions:actions()});

it('derives entry requests from semantic actions so moving an entry preserves its identity and follows its new time',()=>{
  const drafts=actions(),value=plan(),before=inspectCnPlanningSwitchPlan({plan:value,planning,actions:drafts});
  expect(before.issues).toEqual([]);
  expect(before.playerSwitches.inputs.map(i=>[i.timeMs,i.targetSlot])).toEqual([[0,1],[2600,0],[5000,1]]);
  drafts[2].startMs=6200;
  const after=inspectCnPlanningSwitchPlan({plan:value,planning,actions:drafts});
  expect(after.playerSwitches.inputs.at(-1)).toMatchObject({id:before.playerSwitches.inputs.at(-1).id,timeMs:6200,entryActionId:'a2'});
  expect(value.exits).toEqual([{id:'cut',timeMs:2600}]);
});

it('keeps disabled legacy plans on the existing input path and supports an already controlled start with no switches',()=>{
  expect(inspectCnPlanningSwitchPlan({plan:{enabled:false},planning,actions:actions()}).playerSwitches).toBeUndefined();
  const value=normalizeCnPlanningSwitchPlan({enabled:true,initialControlled:'observed',externalCharacterId:101003,exits:[]},{planning});
  const result=inspectCnPlanningSwitchPlan({plan:value,planning,actions:[createCnPlanningActionDraft({id:'E',skillId:10101012})]});
  expect(result.issues).toEqual([]);expect(result.playerSwitches.inputs).toEqual([]);expect(result.playerSwitches.initial.controlledSlot).toBe(1);
});

it('does not turn a cleared external member or missing exit time into another hero or zero milliseconds',()=>{
  const value=normalizeCnPlanningSwitchPlan({enabled:true,initialControlled:'external',externalCharacterId:null,exits:[{id:'cut',timeMs:null}]},{planning});
  expect(value.externalCharacterId).toBeNull();expect(value.exits[0].timeMs).toBeNull();
  const result=inspectCnPlanningSwitchPlan({plan:value,planning,actions:actions()});
  expect(result.issues.join(' ')).toContain('外部队员');expect(result.issues.join(' ')).toContain('20ms');expect(result.markers).toEqual([]);
});

it('rejects ambiguous same-frame switches and keeps historical source identities unchanged',()=>{
  const value=plan();value.exits[0].timeMs=5000;
  expect(inspectCnPlanningSwitchPlan({plan:value,planning,actions:actions()}).issues.join(' ')).toContain('同一时点');
  const old=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:CN_2302423_PLANNING_CATALOG});
  expect(inspectCnPlanningSwitchPlan({plan:plan(),planning:old,actions:actions()}).issues.join(' ')).toContain('当前客户端');
  expect(old.source.sourceSnapshotId).toBe('cn-pc-2302423-planning');
});
