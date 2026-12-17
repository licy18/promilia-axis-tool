import { compileCnActionProgramInputs } from './compileCnActionProgramInputs';
import { compileCnV2ProgramRuns } from '../mechanics/cnActionProgramLifecycle';
import { bindCnProgramBridges, compileCnActionBridges } from '../mechanics/cnActionBridges';
import { compileCnProject } from './compileCnProject';
import {compileCnSharedIndependentPrograms} from './compileCnSharedIndependentPrograms';

// Resolve a declared continuation from the actual predecessor clock/bridge.
// Duration and internal source-level remain explicit until their auto binding
// is available. Chained declarations are resolved in dependency order.
export function expandCnBridgeSuccessors({ project, scenario, gameData, contract, compile=compileCnProject }) {
  const selections = contract?.automaticActionBridges?.successors;
  if (selections == null) return scenario;
  if (!Array.isArray(selections) || !contract.automaticActionPrograms)
    throw new Error('CN bridge successors require automatic program inputs');
  const expanded = {...project,actions:project.actions.map(action=>({...action}))}, used = new Set();
  const derivations = structuredClone(scenario.cnBridgeDerivations??[]);
  const counterDerivations=structuredClone(scenario.cnCounterDerivations??[]);
  const instantSources=structuredClone(scenario.cnInstantCounterSources??[]);
  const postCounterDerivations=structuredClone(scenario.cnPostCounterInputDerivations??[]);
  const triggeredDerivations=structuredClone(scenario.cnTriggeredSkillDerivations??[]);
  const reserved=new Set(project.actions.map(a=>a.id)), sources=new Set();
  for(const selection of selections) {
    if(!selection?.actionId||reserved.has(selection.actionId)||sources.has(selection.sourceActionId))
      throw new Error('CN successor requires one actual bridge request and unique explicit duration/level');
    reserved.add(selection.actionId);sources.add(selection.sourceActionId);
  }
  if(!Array.isArray(contract.automaticActionBridges.inputs)||contract.automaticActionBridges.inputs.some(i=>!reserved.has(i.actionId)))
    throw new Error('CN chained input references an undeclared action');
  const pending=[...selections];
  while(pending.length) {
    const index=pending.findIndex(s=>scenario.actions.some(a=>a.id===s.sourceActionId));
    if(index<0) throw new Error('CN successor dependency is missing or cyclic');
    const selection=pending.splice(index,1)[0];
    // Later explicit actions may temporarily overlap a predecessor's reference
    // duration until this continuation cuts it. They must not execute while
    // resolving the current prefix.
    const sourceIndex=scenario.actions.findIndex(a=>a.id===selection.sourceActionId);
    const prefix={...scenario,actions:scenario.actions.slice(0,sourceIndex+1)};
    const present=new Set(prefix.actions.map(a=>a.id));
    const runs = compileCnActionProgramInputs({ scenario:prefix, binding: contract.automaticActionPrograms,contract,
      deferSharedSourcePrefixes:contract.independentPrograms?.policy==='preloaded-shared-world-reference' });
    const output = contract.independentPrograms?.policy==='preloaded-shared-world-reference'
      ? compileCnSharedIndependentPrograms({runs,scenario:prefix,contract}) : compileCnV2ProgramRuns(runs);
    const bridgeBinding={...contract.automaticActionBridges,inputs:contract.automaticActionBridges.inputs.filter(i=>present.has(i.actionId))};
    const bound = bindCnProgramBridges({ scenario:prefix, operations: output.unhandled, binding: bridgeBinding });
    const { requests } = compileCnActionBridges({ scenario:prefix, bridges: bound.bridges });
    requests.push(...bound.interruptRequests);
    requests.push(...bound.chargingRequests);
    const found = requests.filter(r => r.sourceActionId === selection.sourceActionId);
    const predecessor = expanded.actions.find(a => a.id === selection.sourceActionId);
    if (found.length !== 1 || !predecessor || used.has(selection.sourceActionId) || !selection.actionId ||
        expanded.actions.some(a => a.id === selection.actionId) || !Number.isSafeInteger(selection.durationMs) || selection.durationMs <= 0 ||
        !Number.isSafeInteger(selection.skillLevel) || selection.skillLevel < 1)
      throw new Error('CN successor requires one actual bridge request and unique explicit duration/level');
    const request = found[0];
    const actor = scenario.actors.find(a => a.id === request.actorId);
    const targets = contract.automaticActionPrograms.templates.filter(t => t.skillId === request.targetSkillId &&
      t.ownerKey === `hero:${actor.characterId}` && t.program?.formIndex === request.targetSkillIndex);
    if (targets.length !== 1) throw new Error('CN successor source form missing or ambiguous');
    if(selection.skillLevelSource!=null&&selection.skillLevelSource!=='actor-owned')throw new Error('CN successor skill level source unsupported');
    const level=selection.skillLevelSource==='actor-owned'?(actor.nativeOwnedSkills?.levels?.[request.targetSkillId]??selection.skillLevel):selection.skillLevel;
    if (request.timeMs <= predecessor.startMs || request.timeMs > predecessor.startMs + predecessor.durationMs)
      throw new Error('CN successor request outside predecessor');
    predecessor.durationMs = request.timeMs - predecessor.startMs;
    expanded.actions.push({ id: selection.actionId, type: 'skill', actorId: request.actorId, targetId: predecessor.targetId,
      skillId: request.targetSkillId, skillLevel: level, startMs: request.timeMs, durationMs: selection.durationMs });
    used.add(selection.sourceActionId);
    derivations.push({ actionId: selection.actionId, ...request });
    scenario=compile(expanded,gameData,{cnActionCostPolicy:contract.actionCosts?.policy,cnInstantCounterSources:instantSources});
    scenario.cnBridgeDerivations=[...derivations];
    if(counterDerivations.length)scenario.cnCounterDerivations=structuredClone(counterDerivations);
    if(instantSources.length)scenario.cnInstantCounterSources=[...instantSources];
    if(postCounterDerivations.length)scenario.cnPostCounterInputDerivations=structuredClone(postCounterDerivations);
    if(triggeredDerivations.length)scenario.cnTriggeredSkillDerivations=structuredClone(triggeredDerivations);
  }
  scenario.cnBridgeDerivations = derivations;
  return scenario;
}
