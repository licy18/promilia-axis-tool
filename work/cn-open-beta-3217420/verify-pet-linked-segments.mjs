import assert from 'node:assert/strict';

export function verifyPetLinkedSegments(report, petDefinition) {
  const spawns=new Map(report.bulletSpawns.map(row=>[row.instanceId,row]));
  const stops=new Map(report.bulletStops.map(row=>[row.bulletInstanceId,row.timeMs]));
  const definitions=new Map(petDefinition.bulletGraph.bullets.map(row=>[row.bulletId,row]));
  const links=[...spawns.values()].filter(row=>row.nativeLinkShot?.role==='link');
  const hitByLink=new Map(links.map(row=>[row.instanceId,[]]));
  for(const hit of report.deltas){
    if(hit.trackKey==='enemyHpDamage')hitByLink.get(hit.sourceIdentity?.nativePetBulletInstanceId)?.push(hit);
  }
  assert(links.length>0,'奇波普通技需要生成实际链接弹体');
  const casts=new Set(),leaves=new Set();
  const groups=links.map(link=>{
    const {emitterId,startId,targetIds}=link.nativeLinkShot;
    const start=spawns.get(startId),target=spawns.get(targetIds[0]),parent=spawns.get(link.parentBulletInstanceId);
    assert(targetIds.length===1&&start&&target&&parent);
    assert.deepEqual([start,target].map(node=>node.nativeLinkShot.shotIndex),[0,1]);
    assert([start,target].every(node=>node.nativeLinkShot.role==='endpoint'&&node.nativeLinkShot.emitterId===emitterId&&
      node.parentBulletInstanceId===parent.instanceId&&node.bornTimeMs>parent.bornTimeMs&&node.bornTimeMs<link.bornTimeMs));
    const definition=definitions.get(link.bulletId);
    const leafIds=new Set(definition.branches.filter(branch=>branch.conditions.some(condition=>condition.conditionType.rawValue===12))
      .flatMap(branch=>branch.actions.filter(action=>action.actionType===0).flatMap(action=>action.elements.map(element=>element.elementId))));
    const end=stops.get(link.instanceId),parentEnd=stops.get(parent.instanceId),startEnd=stops.get(start.instanceId);
    const hits=hitByLink.get(link.instanceId).sort((a,b)=>a.timeMs-b.timeMs);
    assert(leafIds.size&&Number.isSafeInteger(end)&&hits.length>1);
    for(const [index,hit]of hits.entries()){
      const identity=hit.sourceIdentity;
      assert(hit.delta>0&&hit.timeMs>link.bornTimeMs&&hit.timeMs<=end&&(!startEnd||hit.timeMs<startEnd));
      assert(identity.projectileOriginTimeMs===link.bornTimeMs&&leafIds.has(identity.elementConfigId)&&
        identity.attackerEntityId===identity.nativePetInstanceId&&identity.sourceEntityId===identity.nativePetInstanceId);
      if(index>0)assert(hit.timeMs-hits[index-1].timeMs>=definition.collision.repeatTime);
      casts.add(identity.nativePetCastId);leaves.add(identity.elementConfigId);
    }
    const afterParent=hits.filter(hit=>hit.timeMs>parentEnd).length;
    assert(afterParent>0,'发射父弹体到期后，链接按自己的时钟继续命中');
    return {parentBulletId:parent.bulletId,linkBulletId:link.bulletId,born:link.bornTimeMs,end,parentEnd,startEnd,
      endpointLeadMs:link.bornTimeMs-start.bornTimeMs,hits:hits.length,afterParent,hitTimes:hits.map(hit=>hit.timeMs)};
  });
  return {groups,casts:[...casts],leaves:[...leaves],hits:groups.reduce((sum,row)=>sum+row.hits,0),
    afterParent:groups.reduce((sum,row)=>sum+row.afterParent,0)};
}
