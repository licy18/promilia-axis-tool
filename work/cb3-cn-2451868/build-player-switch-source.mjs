import {readFile,writeFile} from 'node:fs/promises';
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const graphs=await read('../visual-continuation/switch-behavior-graphs-245-20261017.json');
const config=await read('../visual-continuation/switch-config-current-20261017.json');
const heroes=await read('../cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/hero.json');
const behavior=await read('../cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/battle_behaviortree.json');
const row=behavior.rows.find(r=>r.id===199001);
if(row.behaviorTree!=='Config/Battle/BehaviorTree/ast_behavior_hero_main.asset')throw new Error('Current hero graph path changed');
const summarize=object=>{
  const graph=JSON.parse(object.data._serializedGraph),ids=new Set(graph.nodes.map(n=>n.$id)),edges=[];
  if(ids.size!==graph.nodes.length||graph.nodes[0].$id!=='0')throw new Error('Graph root or identities ambiguous');
  for(const edge of graph.connections){const from=edge._sourceNode.$ref,to=edge._targetNode.$ref;
    if(!ids.has(from)||!ids.has(to))throw new Error('Graph edge target missing');edges.push([from,to]);}
  const reachable=new Set(),queue=['0'];while(queue.length){const id=queue.pop();if(reachable.has(id))continue;reachable.add(id);queue.push(...edges.filter(e=>e[0]===id).map(e=>e[1]));}
  const mutations=graph.nodes.filter(n=>n._action?.$type==='Lens.Gameplay.Modules.BigWorld.CanvasNodes.Player.ChangeSwitchEnergy')
    .map(n=>({nodeId:n.$id,delta:n._action.energyChange,reachable:reachable.has(n.$id)}));
  return {logicalName:object.logicalName,packageBuild:object.packageBuild,pathId:object.pathId,jsonKey:object.data.m_JsonKey,
    root:'0',reachable:[...reachable].sort((a,b)=>Number(a)-Number(b)),unreachable:[...ids].filter(id=>!reachable.has(id)),mutations,edges};
};
const normalized=graphs.objects.map(summarize),main=normalized.find(g=>g.logicalName.endsWith('_hero_main'));
if(!main||main.mutations.some(m=>m.reachable))throw new Error('Main graph energy policy needs a new runtime binding');
const mainGraph=JSON.parse(graphs.objects.find(o=>o.logicalName===main.logicalName).data._serializedGraph);
const node=id=>mainGraph.nodes.find(n=>n.$id===id)?._action;
if(node('26')?.isSweepCancel!==true||!node('26').$type.endsWith('.WaitActiveSkillEnd')||
    !node('29')?.$type.endsWith('.Wait')||!node('30')?.$type.endsWith('.StopSkill')||!node('33')?.$type.endsWith('.EntityLeave'))
  throw new Error('Current no-leave-skill fallback graph changed');
const specialState=await readFile(new URL('./hotfix-assemblies/inspection/SpecialStateBehaviorData.cs',import.meta.url),'utf8');
const names=type=>{
  const block=specialState.match(new RegExp('enum '+type+'\\s*\\{([^}]+)\\}'))?.[1]?.replace(/\[[^\]]*\]/g,'');
  if(!block||block.includes('='))throw new Error('Explicit enum assignment needs a new source reader');
  return block.split(',').map(s=>s.trim()).filter(Boolean);
};
const swapType=names('ESpecialStateBehaviorType').indexOf('SwapCancel'),points=names('SwapCancelPointType');
if(swapType<0||points.join('|')!=='FullCycle|StartPoint|EndPoint')throw new Error('Current swap state enum source changed');
const battle=config.objects.find(o=>o.logicalName==='d_assets_resourcesassets_config_battle_ast_globalbattleconfig').data;
const source={id:'cn-player-switch-current-code-v1',sourceSnapshotId:'cn-pc-2451868-planning',dataBuild:'2451868',mechanicsBuild:'2160028',
  rulesetId:'cn-pc-0.3.0.6',defaultPackageBuild:config.packageBuild,
  defaults:{maximumSwitchEnergy:battle.maximumSwitchEnergy,defaultSwitchEnergy:battle.defaultSwitchEnergy,
    switchEnergyRecoverSeconds:battle.switchEnergyRecoverTime,switchStateCooldownMs:battle.switchStateTime,
    formationDeadlineSeconds:1},heroBehaviorById:Object.fromEntries(heroes.rows.map(h=>[h.id,h.leaveBehaviorId])),
  graphPolicy:'first-node-prime-reachable-current-world-no-ai-override',defaultBehaviorId:199001,activeGraph:main.logicalName,
  switchEnergyDelta:0,graphs:normalized,
  exit:{policy:'source-hero-main-no-leave-skill-reference',sourceSlot:201,waitActiveNode:'26',delayNode:'29',stopNode:'30',leaveNode:'33',
    graphDelaySeconds:node('29').waitTime._value,activeSkillTimeoutSeconds:6,swapStateType:swapType,
    fullCyclePoint:points.indexOf('FullCycle'),startPoint:points.indexOf('StartPoint'),endPoint:points.indexOf('EndPoint')},
  codeEvidence:['HeroSwitchComponent.cs','PlayerUnitAdapter.cs','PlayerEntity.cs','PlayerData.cs','PlayerSwitchSystem.cs',
    'DataPropertyUtility.cs','AliveGraphSystem.cs','CanvasJSONSerializer.cs','CanvasGraph.cs','CanvasGraphSource.cs','BehaviourTree.cs',
    'SwitchExitBehavior.cs','HeroLeaveAction.cs','WaitActiveSkillEnd.cs','CanvasWait.cs','CanvasActionTask.cs',
    'CanvasStopSkill.cs','CanvasEntityLeave.cs','CommonSkillState.cs','SpecialStateBehavior.cs','SpecialStateBehaviorData.cs']
    .map(name=>'work/cb3-cn-2451868/hotfix-assemblies/inspection/'+name),
  dataEvidence:['work/visual-continuation/switch-behavior-graphs-245-20261017.json','work/visual-continuation/switch-config-current-20261017.json'],
  scope:'当前世界角色aiId=0的逻辑切人前置与资源时钟；地面默认空间许可参考。几何、完整队伍、离场持续动作与实战初始化另行验收'};
await writeFile(new URL('../../src/data/cnPlayerSwitchSource.json',import.meta.url),JSON.stringify(source)+'\n');
console.log(JSON.stringify({heroes:heroes.rows.length,sourceSnapshotId:source.sourceSnapshotId,defaults:source.defaults,graphs:normalized.map(g=>({name:g.logicalName,unreachable:g.unreachable,mutations:g.mutations}))}));
