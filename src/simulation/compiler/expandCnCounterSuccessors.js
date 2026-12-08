import {compileCnProject} from './compileCnProject';
import {createCnCombatTimelinePreview as createCnCombatTimelineAdapter} from '../mechanics/cnCombatTimelineAdapter';

// Source-triggered casts use the same adapter and action compiler as replay.
export function expandCnCounterSuccessors({project,scenario,gameData,contract}) {
  const selections=contract?.counterTriggers?.successors;
  if(selections==null) return scenario;
  if(!Array.isArray(selections)||!contract.automaticActionPrograms||contract.counterTriggers.executeIndexDispel!==true)
    throw new Error('CN counter successors require automatic programs and index dispel');
  if(!selections.length)return scenario;
  const bridgeDerivations=scenario.cnBridgeDerivations??[];
  if(bridgeDerivations.length&&(selections.length!==1||!selections[0].sourceActionId||
      scenario.actions.at(-1)?.id!==selections[0].sourceActionId||
      contract.automaticActionBridges.inputs.some(i=>i.actionId===selections[0].sourceActionId)))
    throw new Error('CN mixed counter expansion requires a terminal source without future routed inputs');
  const expanded=structuredClone(project),derivations=structuredClone(scenario.cnCounterDerivations??[]),instantSources=structuredClone(scenario.cnInstantCounterSources??[]);
  const postCounterDerivations=structuredClone(scenario.cnPostCounterInputDerivations??[]);
  const triggeredDerivations=structuredClone(scenario.cnTriggeredSkillDerivations??[]);
  if(bridgeDerivations.length||derivations.length)expanded.actions=scenario.actions.map(a=>({id:a.id,type:'skill',actorId:a.actorId,targetId:a.targetId,
    skillId:a.skillId,skillLevel:a.skillLevel,startMs:a.startMs,durationMs:a.endMs-a.startMs}));
  for(const selection of selections) {
    const byAction=typeof selection.sourceActionId==='string'&&selection.sourceActionId.length>0;
    const byEvent=typeof selection.eventId==='string'&&selection.eventId.length>0;
    if(byAction===byEvent||byAction&&!expanded.actions.some(a=>a.id===selection.sourceActionId))
      throw new Error('CN counter successor requires exactly one existing source action or event selector');
    if(!selection.actionId||expanded.actions.some(a=>a.id===selection.actionId)||!Number.isSafeInteger(selection.durationMs)||selection.durationMs<=0||
        !Number.isSafeInteger(selection.skillLevel)||selection.skillLevel<1||derivations.some(d=>byEvent?d.eventId===selection.eventId:d.sourceActionId===selection.sourceActionId))
      throw new Error('CN counter successor requires unique action/event and explicit duration/level');
    const state=createCnCombatTimelineAdapter({scenario,contract,counterPreviewEventId:byEvent?selection.eventId:null,counterPreviewActionId:byAction?selection.sourceActionId:null});
    const requests=state.counterTriggers.requests.filter(r=>(byAction?r.sourceActionId===selection.sourceActionId:r.eventId===selection.eventId)&&r.kind==='cast-skill');
    const event=state.counterTriggers.events.find(e=>e.id===requests[0]?.eventId);
    const predecessor=expanded.actions.find(a=>a.id===event?.actionId);
    if(requests.length!==1||!predecessor||requests[0].actorId!==predecessor.actorId)
      throw new Error('CN counter successor requires an actually triggered source action');
    const request=requests[0],f=request.fields;
    if(request.timeMs<predecessor.startMs||request.timeMs>predecessor.startMs+predecessor.durationMs)
      throw new Error('CN counter successor outside predecessor');
    const explicitEvents=[...(contract.packets??[]),...(contract.layerInjections??[]),...(contract.counterDispels??[]),
      ...(contract.skillIndexEvents??[]),...(contract.markConsumptions??[]),...(contract.windConsumeRequests??[]),
      ...(contract.actionLayerBindings?.receipts??[])];
    if(explicitEvents.some(e=>(e.actionId??e.sourceActionId)===predecessor.id&&e.timeMs>request.timeMs))
      throw new Error('CN counter interruption leaves manual source events beyond the cut');
    predecessor.durationMs=request.timeMs-predecessor.startMs;
    if(predecessor.durationMs===0) instantSources.push(predecessor.id);
    expanded.actions.push({id:selection.actionId,type:'skill',actorId:request.actorId,targetId:predecessor.targetId,
      skillId:f.param1,skillLevel:selection.skillLevel,startMs:request.timeMs,durationMs:selection.durationMs});
    derivations.push({actionId:selection.actionId,eventId:event.id,sourceActionId:predecessor.id,actorId:request.actorId,
      skillId:f.param1,formIndex:f.param3,timeMs:request.timeMs,sourceSequencePath:[...request.sourceSequencePath,1]});
    scenario=compileCnProject(expanded,gameData,{cnActionCostPolicy:contract.actionCosts?.policy,cnInstantCounterSources:instantSources});
    scenario.cnCounterDerivations=[...derivations];
    scenario.cnInstantCounterSources=[...instantSources];
    if(bridgeDerivations.length)scenario.cnBridgeDerivations=structuredClone(bridgeDerivations);
    if(postCounterDerivations.length)scenario.cnPostCounterInputDerivations=structuredClone(postCounterDerivations);
    if(triggeredDerivations.length)scenario.cnTriggeredSkillDerivations=structuredClone(triggeredDerivations);
  }
  // Recheck the truncated predecessor still produces its trigger and the cast runs.
  createCnCombatTimelineAdapter({scenario,contract});
  return scenario;
}
