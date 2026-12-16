import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {CN_STATIC_HANDOFF_CATALOG,lookupCnStaticNormalRoute} from '../../domain/cnStaticHandoffCatalog';
import {resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {projectCnPlanningTimeline,resolveCnStaticNormalChainPlan,resolveCnStaticHandoffGuide,
  projectCnHandoffRuler,snapCnHandoffRuler} from '../../domain/cnPlanningTimeline';

const prefixKinds=['charged-attack','star-skill','ultimate'];
const refreshedIds=[107002,107003,109001,111001,112002,199001,199002];
let drafts,baseline,planning,worker;

function draft(characterId,slot,startMs,id){
  return drafts.createCnPlanningActionDraft({id,characterId,skillId:characterId*100+slot,startMs,
    normalInputMode:slot===1?'tap':null});
}

function input(characterId,actions,overrides={}){
  return {planning,characterId,actions,teamSlots:[{characterId}],initialActorId:`actor-${characterId}`,
    baseline:{...baseline,initialEnergy:100,...overrides},observationMs:30000};
}

const run=options=>worker({kind:'cn-planning',bossScope:true,resultMode:'timeline',options});

describe('ordered 3217420 normal routes',()=>{
  beforeAll(async()=>{
    vi.stubEnv('MODE','cn-boss-public-beta');
    vi.resetModules();
    const [runtime,draftApi,calculation]=await Promise.all([import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../domain/cnPlanningDraft'),import('../../domain/cnPlanningCalculation')]);
    worker=runtime.createCnPlanningWorkerRuntime();
    drafts=draftApi;
    baseline=calculation.CN_PLANNING_REFERENCE_BASELINE;
    planning=drafts.createCurrentCnPlanning();
  });
  afterAll(()=>{vi.unstubAllEnvs();vi.resetModules();});

  it.each(CN_STATIC_HANDOFF_CATALOG.characterIds)('matches the real %s opening and H/E/R routes in order',async characterId=>{
    const ids=Array.from({length:12},(_,i)=>`normal-${i}`);
    for(const [kind,slot] of [['open',null],...prefixKinds.map((kind,i)=>[kind,[10,12,13][i]])]){
      const witness=lookupCnStaticNormalRoute(characterId,kind);
      expect(witness,kind).toBeTruthy();
      const prefix=slot==null?[]:[draft(characterId,slot,0,'predecessor')];
      const options=input(characterId,prefix);
      const at=slot==null?1200:witness.entryDeltaMs;
      const dropped=resolveCnStaticNormalChainPlan({...options,ids,startMs:at});
      const clicked=resolveCnStaticNormalChainPlan({...options,ids});
      expect(dropped).toMatchObject({status:'ready',startMs:at});
      expect(clicked).toMatchObject({status:'ready',startMs:slot==null?0:at});
      expect(dropped.route.map(row=>[row.controlId,row.formIndex,row.startMs-at]))
        .toEqual(clicked.route.map(row=>[row.controlId,row.formIndex,row.startMs-clicked.startMs]));
      const actual=await run({...options,actions:[...prefix,...dropped.actions]});
      expect(actual.ok,actual.error).toBe(true);
      const lives=new Map(actual.report.mainSkillLifecycles.map(life=>[life.actionId,life]));
      for(const step of dropped.route){
        expect(['normal','normal-replacement','follow-up']).toContain(step.routeKind);
        expect(lives.get(step.actionId)).toMatchObject({controlId:step.controlId,formIndex:step.formIndex,startedAtMs:step.startMs});
        const group=actual.report.triggeredSkillGroups?.find(row=>row.actionId===step.actionId);
        const phases=(group?.sourceActionIds??[]).filter(id=>id!==step.actionId).map(id=>lives.get(id));
        expect(phases.map(life=>[life.controlId,life.formIndex,life.startedAtMs-step.startMs]))
          .toEqual(step.followingPhases.map(phase=>[phase.controlId,phase.formIndex,phase.deltaMs]));
      }
    }
  });

  it.each(refreshedIds)('uses the witnessed cutoff and safe point for each new %s form',async characterId=>{
    const entries=CN_STATIC_HANDOFF_CATALOG.entries.filter(entry=>entry.characterId===characterId&&entry.inputWitness);
    expect(entries.length).toBeGreaterThan(0);
    for(const entry of entries){
      const start=-entry.inputWitness[0][1];
      const actions=entry.inputWitness.map(([skillId,offset,gesture,chargeDurationMs],i)=>drafts.createCnPlanningActionDraft({
        id:`form-${i}`,characterId,skillId,startMs:start+offset,normalInputMode:gesture,chargeDurationMs,
      }));
      const grade=entry.sourceContext.grade;
      const options=input(characterId,actions,{grade,...(grade?{nativePanel:1,characterLevel:100}:{})});
      const result=await run(options);
      expect(result.ok,result.error).toBe(true);
      const root=actions.at(-1),phase=result.report.mainSkillLifecycles.find(life=>life.actionId===root.id);
      expect(phase).toMatchObject({controlId:entry.controlId,formIndex:entry.formIndex,startedAtMs:start});
      const block=projectCnPlanningTimeline({...options,report:result.report,current:true}).find(row=>row.id===root.id);
      expect(block.displayDurationMs).toBeLessThan(entry.naturalStopDeltaMs);
      const [kind,transition]=Object.entries(entry.transitions).find(([kind,t])=>
        kind!=='switch'&&kind!=='ultimate'&&t.status==='verified'&&t.stopsPredecessor);
      const inputType=['normal-attack',...prefixKinds].indexOf(kind)+1;
      const nextSkillId=characterId*100+[1,10,12,13][inputType-1];
      const guide=resolveCnStaticHandoffGuide({...options,actorId:`actor-${characterId}`,report:result.report,current:true,
        actionKind:kind,skillId:nextSkillId});
      const safeAt=start+transition.safeDeltaMs;
      expect(guide).toMatchObject({status:'verified',safe:{inputAtMs:safeAt}});
      expect(snapCnHandoffRuler(projectCnHandoffRuler({guide,timeToPx:ms=>ms/20}),safeAt/20))
        .toMatchObject({kind:'safe',inputAtMs:safeAt});
    }
  });

  it('keeps Pengpeng’s automatic A2 separate from the nine presses with and without passive startup',async()=>{
    const characterId=101007;
    const options=input(characterId,[],{firstPassiveStartup:0});
    const ids=Array.from({length:9},(_,i)=>`peng-${i}`);
    for(const startMs of [0,1200]){
      const plan=resolveCnStaticNormalChainPlan({...options,ids,startMs});
      expect(plan).toMatchObject({status:'ready',startMs});
      expect(plan.actions).toHaveLength(9);
      expect(plan.actions.every(row=>row.skillId===10100701)).toBe(true);
      expect(plan.route[0]).toMatchObject({controlId:10100701,formIndex:0,startMs,
        followingPhases:[{controlId:10100702,formIndex:0,deltaMs:160,routeKind:'forced-auto'}]});
    }
    const passive=input(characterId,[],{firstPassiveStartup:1});
    expect(resolveCnStaticNormalChainPlan({...passive,ids})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...passive,ids,startMs:0})).toBeNull();
    expect(resolveCnStaticNormalChainPlan({...options,ids,startMs:0,
      baselinesByCharacter:{[characterId]:passive.baseline}})).toBeNull();

    const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'normal-chain',
      options:{...passive,normalChain:{characterId,ids,startMs:0}}});
    expect(result.ok,result.error).toBe(true);
    expect(result.report.normalChainPlan.actions).toHaveLength(9);
    const firstGroup=result.report.triggeredSkillGroups.find(group=>group.actionId===ids[0]);
    const phases=firstGroup.sourceActionIds.map(id=>result.report.mainSkillLifecycles.find(row=>row.actionId===id));
    expect(phases.map(row=>[row.controlId,row.formIndex,row.startedAtMs])).toEqual([
      [10100701,0,0],[10100702,0,160],
    ]);
  });

  it('uses the same ordered boundaries in the Worker fallback and honors a blocked explicit entry',async()=>{
    const maxInputs=Math.max(...resolveCnPlanningSource(planning).heroes.map(hero=>hero.normalChain.maxInputs));
    const ids=Array.from({length:maxInputs},(_,i)=>`fallback-${i}`);
    for(const [characterId,slot,startMs] of [[111001,null,0],[103002,10,3500],[101008,12,1920]]){
      const options=input(characterId,slot==null?[]:[draft(characterId,slot,0,'predecessor')]);
      const plan=resolveCnStaticNormalChainPlan({...options,ids,startMs});
      const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'normal-chain',
        options:{...options,normalChain:{characterId,ids,startMs}}});
      expect(result.ok,result.error).toBe(true);
      expect(result.report.normalChainPlan.actions.map(row=>row.startMs)).toEqual(plan.route.map(row=>row.startMs));
      const lives=new Map(result.report.mainSkillLifecycles.map(row=>[row.actionId,row]));
      for(const step of plan.route)expect(lives.get(step.actionId)).toMatchObject({controlId:step.controlId,formIndex:step.formIndex});
    }
    const characterId=199003,startMs=2320;
    const options=input(characterId,[draft(characterId,12,0,'predecessor')]);
    expect(resolveCnStaticNormalChainPlan({...options,ids,startMs})).toMatchObject({status:'blocked',nextReadyMs:4320});
    const charged=await worker({kind:'cn-planning',bossScope:true,resultMode:'normal-chain',
      options:{...options,normalChain:{characterId,ids,startMs}}});
    expect(charged).toMatchObject({ok:false,error:expect.stringContaining('派生特殊重击')});
    const emptyEnergy=input(characterId,[draft(characterId,13,0,'predecessor')],{initialEnergy:0});
    expect(resolveCnStaticNormalChainPlan({...emptyEnergy,ids,startMs:8600})).toMatchObject({status:'blocked'});
  });
});
