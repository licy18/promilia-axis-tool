import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';

const incoming=199001;
const shieldOwner=108005;
let run,draft,baseline,planning;

function skill(hero,slot,{chargeDurationMs=null}={}) {
  return draft.createCnPlanningActionDraft({characterId:hero,id:'lead',skillId:hero*100+slot,startMs:0,chargeDurationMs});
}

function switchAt(source,target,startMs,id='sw') {
  return draft.createCnPlanningSwitchDraft({id,actorCharacterId:source,targetCharacterId:target,startMs});
}

const execute=(hero,actions,resultMode='timeline')=>run({kind:'cn-planning',bossScope:true,resultMode,options:{planning,
  observationMs:30000,baseline,teamSlots:[{characterId:hero},{characterId:incoming}],initialActorId:`actor-${hero}`,actions}});

function bodies(report) {
  return report.mainSkillLifecycles.map(life=>[life.actionId,life.controlId,life.formIndex,life.startedAtMs,life.stoppedAtMs,life.termination]);
}

describe('3217420 early team switches',()=>{
  beforeAll(async()=>{
    vi.stubEnv('MODE','cn-boss-public-beta');
    vi.resetModules();
    const [worker,drafts,calculation]=await Promise.all([import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../domain/cnPlanningDraft'),import('../../domain/cnPlanningCalculation')]);
    draft=drafts;
    run=worker.createCnPlanningWorkerRuntime();
    baseline={...calculation.CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,nativePanel:1,characterLevel:50};
    planning=draft.createCurrentCnPlanning();
  });
  afterAll(()=>{vi.unstubAllEnvs();vi.resetModules();});

  it('moves Karutaru’s one logical R shield twice and expires the final physical instance',async()=>{
    const sourceId=`actor-${shieldOwner}`,targetId=`actor-${incoming}`;
    const result=await execute(shieldOwner,[skill(shieldOwner,13),switchAt(shieldOwner,incoming,7680),
      switchAt(incoming,shieldOwner,10000,'back')],'full');
    expect(result.ok,result.error).toBe(true);
    const report=result.report;
    const original=report.actorShields[sourceId],recipient=report.actorShields[targetId];
    const [grant,remove,reattach,expire]=original.history;
    const [inherit,returnShield]=recipient.history;
    expect(original.history).toHaveLength(4);
    expect(recipient.history).toHaveLength(2);
    expect(grant).toMatchObject({operation:'grant',timeMs:0,after:[{remaining:356}]});
    expect(remove).toMatchObject({operation:'remove',shieldId:grant.shieldId,timeMs:7680,
      before:[{id:grant.shieldId,remaining:356}],after:[{id:grant.shieldId,remaining:0}]});
    expect(inherit).toMatchObject({operation:'grant',timeMs:7680,after:[{id:inherit.shieldId,remaining:356}]});
    expect(returnShield).toMatchObject({operation:'remove',shieldId:inherit.shieldId,timeMs:10000,
      before:[{id:inherit.shieldId,remaining:356}],after:[{id:inherit.shieldId,remaining:0}]});
    expect(reattach).toMatchObject({operation:'grant',timeMs:10000,after:[{remaining:0},{id:reattach.shieldId,remaining:356}]});
    expect(expire).toMatchObject({operation:'remove',shieldId:reattach.shieldId,timeMs:27140,
      after:[{remaining:0},{remaining:0}]});
    const physical=[original.finalState[0],recipient.finalState[0],original.finalState[1]];
    expect(physical.map(row=>row.nativeOrder.instanceId)).toEqual([1,2,3]);
    for(const shield of physical)expect(shield).toMatchObject({kind:'value',remaining:0,damageTypes:[9],elementTypes:[10],
      sourceIdentity:{elementId:108005160,nativeExecutorKind:'player'}});
    expect(report.effects.layers.filter(row=>row.kind==='native-source-player-shield-transfer')).toMatchObject([
      {actorId:sourceId,targetActorId:targetId,oldShieldId:grant.shieldId,newShieldId:inherit.shieldId,
        amount:356,timeMs:7680,sourceSequencePath:[384,3,3,0]},
      {actorId:sourceId,targetActorId:sourceId,oldShieldId:inherit.shieldId,newShieldId:reattach.shieldId,
        amount:356,timeMs:10000,sourceSequencePath:[500,3,3,1]},
    ]);
    expect(report.sourcePlayer.elements.filter(row=>row.elementId===108005160).map(row=>[row.timeMs,row.count])).toEqual([[0,1],[27140,0]]);
  });

  it('reports Karutaru’s same-tick order boundary and permits separated release and switch',async()=>{
    const sameTick=await execute(shieldOwner,[skill(shieldOwner,10),switchAt(shieldOwner,incoming,20)]);
    expect(sameTick).toMatchObject({ok:false,error:expect.stringContaining('20ms 与自动派生技能 10800510 的蓄力松手同帧，需要明确先后顺序')});
    const holding=await execute(shieldOwner,[skill(shieldOwner,10,{chargeDurationMs:400}),switchAt(shieldOwner,incoming,20)]);
    expect(holding.ok,holding.error).toBe(true);
    expect(bodies(holding.report)).toEqual([
      ['lead',10800510,0,0,20,'source-player-switch-stop'],['sw:exit',10800522,0,20,1840,'configured-frame-count'],
    ]);
    const released=await execute(shieldOwner,[skill(shieldOwner,10),switchAt(shieldOwner,incoming,40)]);
    expect(released.ok,released.error).toBe(true);
    expect(bodies(released.report)).toEqual([
      ['lead',10800510,0,0,20,'source-input-interruption'],
      [expect.stringMatching(/^auto-charge-/),10800510,1,20,40,'source-player-switch-stop'],
      ['sw:exit',10800522,0,40,1860,'configured-frame-count'],
    ]);
  });

  it.each([[108003,1120,10800342,10800322,1580],[199003,1280,19900343,null,460]])(
    'resolves %i early switches and retains the native release boundary',async(hero,release,releaseSkill,leaveSkill,exitMs)=>{
      for(const at of [20,40]){
        const result=await execute(hero,[skill(hero,10),switchAt(hero,incoming,at)]);
        expect(result.ok,result.error).toBe(true);
        const expected=[['lead',hero*100+10,0,0,at,'source-player-switch-stop']];
        if(leaveSkill)expected.push(['sw:exit',leaveSkill,0,at,at+exitMs,'configured-frame-count']);
        expect(bodies(result.report)).toEqual(expected);
        expect(result.report.playerSwitchExits.exits).toMatchObject([{requestId:'sw',timeMs:at,entityLeft:true,leftAtMs:at+exitMs}]);
        expect(result.report.chargingInputs).toMatchObject([{actionId:'lead',status:'cancelled-before-release',stoppedAtMs:at}]);
      }
      const sameTick=await execute(hero,[skill(hero,10),switchAt(hero,incoming,release)]);
      expect(sameTick).toMatchObject({ok:false,error:expect.stringContaining(`${release}ms 与自动派生技能 ${releaseSkill} 的蓄力松手同帧，需要明确先后顺序`)});
      const late=await execute(hero,[skill(hero,10),switchAt(hero,incoming,release+20)]);
      expect(late.ok,late.error).toBe(true);
      expect(bodies(late.report).slice(0,2)).toEqual([
        ['lead',hero*100+10,0,0,release,'source-input-interruption'],
        [expect.stringMatching(/^auto-charge-/),releaseSkill,0,release,release+20,'source-player-switch-stop'],
      ]);
    });
});
