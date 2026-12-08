import {compileCnV2ProgramRuns} from '../mechanics/cnActionProgramLifecycle';
import {prepareCnIndependentRun,finishCnIndependentRequest,resolveCnIndependentOwnExecution} from './cnIndependentProgramSource';
import {compileCnSharedIndependentPrograms} from './compileCnSharedIndependentPrograms';

// Preloaded, fixed-panel reference. Entity creation latency and dynamic panel
// snapshots need separate evidence; never inherit the owner's cancellation.
export function compileCnIndependentProgramRuns({runs,scenario,contract,petEnergyContext,captureCnTimelineReview}) {
  const policy=contract.independentPrograms;
  if(contract.nativePetCommands&&policy?.policy!=='preloaded-shared-world-reference')
    throw new Error('奇波指挥需要当前共用世界时钟');
  if(policy==null)return compileCnV2ProgramRuns(runs);
  if(policy.policy==='preloaded-shared-world-reference')return compileCnSharedIndependentPrograms({runs,scenario,contract,petEnergyContext,captureCnTimelineReview});
  const terminal=policy.policy==='preloaded-terminal-tail-reference';
  if((policy.policy!=='preloaded-static-panel-reference'&&!terminal)||!Number.isSafeInteger(policy.stepMs)||policy.stepMs<=0||
      contract.automaticActorProperties||contract.automaticBuffSkillIndices||contract.nativeEquipment||
      scenario.actors.some(a=>a.staticScope!=null)||(!terminal&&scenario.actions.length!==1))
    throw new Error('CN independent reference requires one action and explicit fixed panels without dynamic property compilation');
  const ordered=[...scenario.actions].sort((a,b)=>a.startMs-b.startMs);
  if(terminal&&(scenario.actors.length!==1||ordered.some((a,i)=>a.actorId!==scenario.actors[0].id||
      i>0&&a.startMs<ordered[i-1].endMs)))throw new Error('CN terminal independent tail requires sequential single-owner actions');
  const originals=new Map(runs.map(r=>[r.actionId,r]));
  if(originals.size!==runs.length)throw new Error('CN independent reference requires unique source actions');
  const main=runs.map(r=>({...r,selectedOrdinals:r.selectedOrdinals.filter(n=>r.program.instructions.find(i=>i.ordinal===n)?.fields?.independentUse!==true)}));
  const output=compileCnV2ProgramRuns(main);
  const requests=output.journal.filter(j=>j.kind==='independent-skill-request');
  if(terminal) {
    if(requests.length>1||requests.some(r=>r.actionId!==ordered.at(-1)?.id))
      throw new Error('CN terminal independent tail must be the final action and single instance');
    for(const request of requests)for(const freeze of output.freezeRequests.filter(f=>f.accepted)) {
      const released=output.clocks.some(c=>c.journal.some(sample=>sample.timeMs>freeze.timeMs&&sample.timeMs<request.timeMs&&
        sample.freezeTicks?.some(t=>t.kind===freeze.kind&&t.id===freeze.id&&t.complete)));
      if(freeze.timeMs>=request.timeMs||!released)throw new Error('CN terminal tail cannot overlap an unresolved main freeze');
    }
  }
  for(const request of requests) {
    const original=originals.get(request.actionId);
    const prepared=prepareCnIndependentRun({request,original,scenario,contract,policy});
    const {instanceId}=prepared;
    const result=compileCnV2ProgramRuns([prepared.child]);
    for(const key of ['events','receipts','journal','clocks','freezeRequests','spawns'])
      output[key].push(...result[key].map(item=>({...item,independentInstanceId:instanceId,
        ...(key==='spawns'&&prepared.ownerFrameReference?{independentOwnerFrame:prepared.ownerFrameReference}:{}),
        ...(key==='spawns'&&prepared.bulletOwnerReference?{independentBulletOwner:prepared.bulletOwnerReference}:{}),
        ...(key==='receipts'?{injectionTargetActorId:request.actorId,injectionOwnerRouting:'native-owner-or-self',
          independentOwnExecution:resolveCnIndependentOwnExecution(prepared,item),
          ownElementCount:original.program.instructions.find(i=>i.ordinal===item.ordinal)?.ownElements?.length??0}:{})})));
    output.unhandled.push(...result.unhandled);
    output.unhandled=output.unhandled.filter(u=>u.requestId!==request.id);
    finishCnIndependentRequest({request,prepared,clock:result.clocks[0],scenario,contract,policy,
      scope:terminal?'sequential-actions-terminal-independent-reference':'single-action-fixed-panel-independent-reference'});
  }
  return output;
}
