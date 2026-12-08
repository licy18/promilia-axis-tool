// Pure block geometry, like Endaxis's timelineVisibleSkillEnds. These spans
// are never execution facts: durationMs/sourceDurationMs remain core results.
export function projectCnPlanningDragDisplay(actions,{confirmed=false}={}){
  const byLane=new Map(),spans=new Map();
  for(const action of actions){
    if(action.type==='switch'){spans.set(action.id,0);continue;}
    const lane=action.type==='kiboEvent'?`kibo:${action.actorId}`:action.actorId;
    if(!byLane.has(lane))byLane.set(lane,[]);
    byLane.get(lane).push(action);
  }
  for(const group of byLane.values()){
    const sorted=[...group].sort((a,b)=>a.startMs-b.startMs);
    sorted.forEach((action,index)=>{
      const natural=Number.isFinite(action.displayNaturalDurationMs)?action.displayNaturalDurationMs:action.durationMs;
      const duration=Math.max(0,Math.min(Math.max(0,natural??0),(sorted[index+1]?.startMs??Infinity)-action.startMs));
      spans.set(action.id,duration);
    });
  }
  return actions.map(action=>({...action,displayDurationMs:spans.get(action.id),
    displayTimingPending:!confirmed||action.timing?.status!=='computed'||spans.get(action.id)!==action.durationMs}));
}

