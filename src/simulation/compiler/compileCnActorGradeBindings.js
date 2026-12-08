// Explicit-panel actors can supply the verified grade operand without claiming
// that their whole cultivation panel has been compiled from native tables.
export function compileCnActorGradeBindings({scenario,contract}) {
  const source=contract?.actorGradeSource??(scenario.actors.some(a=>a.cultivation?.grade!=null)?'scenario-actors':null);
  if(source==null) return contract;
  if(source!=='scenario-actors') throw new Error('CN actor grade source unsupported');
  const grades=Object.create(null);
  for(const actor of scenario.actors) {
    const grade=actor.cultivation?.grade;
    if(!Number.isInteger(grade)||grade<0||grade>6) throw new Error('CN actor grade binding requires explicit cultivation.grade 0..6');
    grades[actor.id]=grade;
  }
  const result={...contract,actorGradeSource:source};
  if(result.actionLayerBindings) {
    for(const [id,value] of Object.entries(result.actionLayerBindings.gradeByActor??{}))
      if(grades[id]!==value) throw new Error('CN actor grade conflicts with action effect binding');
    result.actionLayerBindings={...result.actionLayerBindings,gradeByActor:{...grades}};
  }
  const bindContext=(damage,actorId)=>{
    if(!damage) return;
    if(!Object.hasOwn(grades,actorId)) throw new Error('CN damage grade actor is not in the scenario');
    const context=damage.formulaContext??={selfActorId:actorId,sourceActorId:actorId};
    if(context.selfActorId!=null&&context.selfActorId!==actorId) throw new Error('CN damage self actor conflicts with its owner');
    context.selfActorId??=actorId;context.sourceActorId??=actorId;
    const sourceId=context.sourceActorId??actorId;
    if(!Object.hasOwn(grades,sourceId)||context.sourceHeroGrade!=null&&context.sourceHeroGrade!==grades[sourceId])
      throw new Error('CN actor grade conflicts with damage formula context');
    context.sourceHeroGrade=grades[sourceId];
  };
  if(result.targetInjections) {
    result.targetInjections={...result.targetInjections,contextsByActor:structuredClone(result.targetInjections.contextsByActor??{})};
    for(const [actorId,context] of Object.entries(result.targetInjections.contextsByActor)) bindContext(context.damage,actorId);
  }
  if(result.packets) result.packets=result.packets.map(packet=>{
    if(!packet.damage?.formulaContext&&!packet.damage?.nativeFormula) return packet;
    const copy={...packet,damage:{...packet.damage,...(packet.damage.formulaContext?{formulaContext:{...packet.damage.formulaContext}}:{})}};
    bindContext(copy.damage,packet.actorId);return copy;
  });
  return result;
}
