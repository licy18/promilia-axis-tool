import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { CN_HIT_ORIGIN_FILTERS, CN_HIT_ORIGIN_RELATIONS, getCnHitIndex, listActionHits,
  projectCnDamageComposition, projectHitDetail, projectHitOrigins } from '../../simulation/projection/cnHitProvenanceProjection';
import { projectCnNativeSkillMultiplier } from '../../simulation/mechanics/cnCombatTimelineAdapter';
import { evaluateCnNativeFormula } from '../../simulation/mechanics/cnNativeFormula';

const HP='enemyHpDamage';
const actorId='actor-101010';
const seq=[1,1,1,1,1,10,12,10,13,10,1,1,1,1];
const times=[0,360,980,1780,2300,3160,4280,6020,7140,12300,13620,14840,16280,17180];
const kit={nativeLoadout:1,soulessenceId:10014,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:0,
  nativeEquipment:[1010211,1020111,1030111,1040111,1050111].map(id=>({id,level:0,quality:0,grade:0}))};
const fixtures=[
  {keys:[10],times:[0],extra:{initialSpecialResources:{101010115:100}}},
  {id:108002,keys:[12],times:[0]},
  {keys:[12],times:[0],extra:{targetShieldValue:1000,maxHp:500,ordinaryCritical:1,ordinaryCriticalSeed:12345}},
  {team:true,extra:{...kit,ordinaryCritical:2,heroFavorabilityLevel:5,maxHp:10000000}},
  {team:true,extra:{...kit,ordinaryCritical:0,heroFavorabilityLevel:5,maxHp:10000000},
    keys:[...seq,1,1,1,1,1,10,12],times:[...times,22600,22960,23580,24380,24900,25760,26900]},
  {team:true,extra:{...kit,initialEnergy:0,maxHp:10000000},keys:seq.slice(0,8),times:times.slice(0,8)},
];

let runtime, draft, base;
function makeOptions({keys=seq,times:at=times,team=false,extra={},id=101010,pet=500001,charges=[]}={}) {
  const actions=keys.map((k,i)=>draft.createCnPlanningActionDraft({characterId:id,id:'a'+i,
    skillId:id*100+k,startMs:at[i],chargeDurationMs:charges[i],...(k===1?{normalInputMode:'tap'}:{})}));
  const baseline={...base,nativePanel:1,initialEnergy:100,characterLevel:100,grade:6,...extra};
  const teamIds=team?[id,107002,199001]:[id];
  const options={planning:draft.createCurrentCnPlanning(),teamSlots:teamIds.map(characterId=>({characterId})),baseline,actions,observationMs:30000};
  if(team&&keys.length!==14)Object.assign(options,{
    baselinesByCharacter:Object.fromEntries(teamIds.map(characterId=>[characterId,{...baseline}])),
    petDeployments:[pet,500537,500092].map((petId,i)=>({ownerActorId:`actor-${teamIds[i]}`,petId,petLevel:100,initialSp:100})),
  });
  else if(team)Object.assign(options,{
    baselinesByCharacter:{[id]:baseline,107002:{...base,nativePanel:1,initialEnergy:100},199001:{...base,nativePanel:1,initialEnergy:100}},
    petDeployments:[{ownerActorId:`actor-${id}`,petId:pet,petLevel:1,initialSp:100}],
  });
  return options;
}

const makeSelection=(index,entry)=>({
  reportRevision:index.reportRevision,trackKey:HP,hitKey:entry.snapshot.hitKey,
  targetId:entry.snapshot.targetId??null,snapshotIndex:entry.snapshotIndex,
});
const findHit=(index,match)=>makeSelection(index,index.hpEntries.find(({snapshot})=>match(snapshot)));
const keysOf=detail=>detail.steps.map(row=>row.stepKind);
const flatRows=rows=>rows.flatMap(row=>[row,...flatRows(row.children??[]),...flatRows(row.inputs??[])]);
const multiplicationSteps=new Set(['world','unified-defense','mastery-critical','element','general','mastery','hit-location',
  'ordinary-critical','hp-level-pressure','restraint','miscellaneous','break','direct-break']);

function expectRecordedFactors(detail,trace){
  for(const row of detail.steps){
    if(row.stepKind==='base-minimum'||row.stepKind==='post-minimum'){
      expect(row.factor).toMatchObject({raw:null,unit:'factor',availability:'missing'});
    }else if(multiplicationSteps.has(row.stepKind)){
      const step=trace[row.stepOrdinal],factor=row.factor.raw;
      expect(row.factor).toMatchObject({raw:step.factor,unit:'factor',availability:'known',evidenceRef:{field:'factor'}});
      expect(Math.fround(factor)).toBe(factor);
      expect(Math.fround(Math.fround(trace[row.stepOrdinal-1].value)*factor)).toBe(step.value);
      expect(row.value.raw).toBe(step.value);
    }
  }
}

it('extracts only source-proved linear coefficients from the frozen native damage ASTs',()=>{
  const {formulas}=JSON.parse(readFileSync(new URL('../../data/generated/cn-character-sources/cn-pc-3217420-planning/cnCharacterSource_109002.json',import.meta.url),'utf8'));
  const parameters=Array(27).fill(0);
  Object.assign(parameters,{0:2600,5:14000,8:1250,16:400,17:500,18:600,20:700});
  const resolveProperty=({typeInt})=>({[-19]:6,[-1]:3,[-15]:2})[typeInt]??4321;
  const read=program=>projectCnNativeSkillMultiplier(program,evaluateCnNativeFormula({program,parameters,resolveProperty}));
  const load=id=>({...formulas.find(row=>row.id===id),build:'3217420'});
  // Formula 2 multiplies 2600 by (10000 + 400 + 500 + 600 + 700) / 10000.
  for(const [id,bps] of [[2,3172],[4,2600],[23,2600],[101,2600],[104,2600],[10003,2600],
    [116,3750],[119,3750],[107205,5200]]){
    expect(read(load(id)),String(id)).toEqual({skillMultiplierAvailability:'known',skillMultiplierBasisPoints:bps});
  }
  for(const id of [5,201])expect(read(load(id))).toMatchObject({skillMultiplierAvailability:'not-applicable',skillMultiplierReason:'fixed-damage'});
  const source=load(4),[attack,parameter]=source.formula;
  for(const formula of [[...source.formula,parameter,{elementType:2,typeInt:6}],
    [attack,attack,{elementType:2,typeInt:8}]]){
    expect(read({...source,formula})).toMatchObject({skillMultiplierAvailability:'not-applicable',skillMultiplierReason:'nonlinear-formula'});
  }
  const seventh={...source,formula:[...source.formula,{elementType:4,customMyFloat:{_serializedValue:7*65536}},
    {elementType:2,typeInt:9}]};
  expect(read(seventh)).toEqual({skillMultiplierAvailability:'known',skillMultiplierRatio:0.26/7});
  parameters[0]=0;
  expect(read(source)).toMatchObject({skillMultiplierAvailability:'not-applicable',skillMultiplierReason:'zero-damage'});
});

async function travelerReport(first,second,steps,observationMs=39000){
  const actions=steps.map(([owner,skill,startMs],i)=>skill==='switch'
    ?draft.createCnPlanningSwitchDraft({id:'a'+i,startMs,actorCharacterId:owner,targetCharacterId:second})
    :draft.createCnPlanningActionDraft({id:'a'+i,characterId:owner,skillId:owner*100+skill,startMs,
      ...(skill===1?{normalInputMode:'tap'}:{})}));
  const result=await runtime({id:23,kind:'cn-planning',bossScope:true,resultMode:'full',options:{
    planning:draft.createCurrentCnPlanning(),teamSlots:[first,second,101003].map(characterId=>({characterId})),
    baseline:{...base,nativePanel:1,characterLevel:100,initialEnergy:100,maxHp:10000000},actions,observationMs,
  }});
  expect(result.ok,result.error).toBe(true);
  return result.report;
}

function huiyingStates(report,actionIds){
  const index=getCnHitIndex(report,'huiying');
  const nodes=new Map();
  for(const actionId of actionIds)for(const hit of listActionHits(index,actionId)){
    for(const node of projectHitOrigins(index,hit.selection,'all').nodes){
      if(node.kind==='effectState'&&node.fields.instanceId.includes('ast_199001189'))nodes.set(node.id,node);
    }
  }
  return [...nodes.values()];
}

function expectConservation(composition,total,count){
  expect(composition).toMatchObject({totalDamage:total,hitCount:count});
  for(const group of [composition.byDamageMode,composition.byElement]){
    expect(group.reduce((sum,row)=>sum+row.damage,0)).toBe(total);
    expect(group.reduce((sum,row)=>sum+row.hitCount,0)).toBe(count);
    expect(group.every(row=>row.share===(total>0?row.damage/total:0))).toBe(true);
    expect(group.map(row=>row.damage)).toEqual(group.map(row=>row.damage).sort((a,b)=>b-a));
  }
}

describe('3217420 full Worker hit provenance A–F',()=>{
  const reports=[];
  const indexes=[];
  beforeAll(async()=>{
    vi.stubEnv('MODE','cn-boss-public-beta');
    vi.resetModules();
    const [worker,drafts,calc]=await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../domain/cnPlanningDraft'),import('../../domain/cnPlanningCalculation'),
    ]);
    draft=drafts;
    base=calc.CN_PLANNING_REFERENCE_BASELINE;
    runtime=worker.createCnPlanningWorkerRuntime();
    for(const [i,config] of fixtures.entries()){
      const result=await runtime({id:i,kind:'cn-planning',bossScope:true,resultMode:'full',options:makeOptions(config)});
      expect(result.ok,result.error).toBe(true);
      reports.push(result.report);
      indexes.push(getCnHitIndex(result.report,String.fromCharCode(65+i)));
    }
  },120000);
  afterAll(()=>{vi.unstubAllEnvs();vi.resetModules();});

  it('preserves every HP row, its original snapshot index, exact points and provider totals',()=>{
    const expected=[[5,2790],[80,14960],[8,500],[154,104346],[209,124469],[87,23076]];
    for(const [i,index] of indexes.entries()){
      const [count,total]=expected[i];
      expect(index.hpEntries).toHaveLength(count);
      let applied=0;
      for(const entry of index.hpEntries){
        const selection=makeSelection(index,entry);
        const detail=projectHitDetail(index,selection);
        expect(detail.status).not.toMatch(/stale|missing|ambiguous/);
        expect(detail.selection).toEqual(selection);
        expect(index.report.snapshots[entry.snapshotIndex]).toBe(entry.snapshot);
        expect(detail.context).toMatchObject({target:{id:entry.snapshot.targetId},actionId:entry.snapshot.actionId,timeMs:entry.snapshot.timeMs});
        const {self,ext,final}=detail.attribution;
        expect(self+ext.reduce((sum,row)=>sum+row.value,0)).toBe(final);
        expect(detail.result.applied.raw).toBe(final);
        expect(detail.context.elementKey).not.toBeNull();
        expect(detail.context.damageMode).not.toBeNull();
        expectRecordedFactors(detail,entry.snapshot.calculationTrace);
        const multiplier=detail.baseRows.find(row=>row.id==='skill-multiplier').value;
        expect(['known','not-applicable']).toContain(multiplier.availability);
        expect(['basis-points','ratio']).toContain(multiplier.unit);
        applied+=final;
      }
      expect(applied).toBe(total);
      expect(getCnHitIndex(reports[i],index.reportRevision)).toBe(index);
      const composition=projectCnDamageComposition(index);
      expectConservation(composition,total,count);
      expect(composition.totalDamage).toBe(index.report.appliedTotals.enemyHpDamage);
      expect(composition.actorOptions.slice(1).reduce((sum,row)=>sum+row.totalDamage,0)).toBe(total);
      for(const source of index.report.damageAttribution.bySource.filter(row=>row.total>0)){
        const ownerId=`actor-${source.heroId}`;
        const owned=projectCnDamageComposition(index,{actorId:ownerId});
        const ownedHits=index.hpEntries.filter(entry=>projectHitDetail(index,makeSelection(index,entry)).context.ownerActorId===ownerId);
        expectConservation(owned,source.total,ownedHits.length);
      }
    }
  });

  it('retains execution identity across a triggered group and a detached summon',()=>{
    const [a,b]=indexes;
    const hits=listActionHits(a,'a0');
    expect(hits).toHaveLength(5);
    expect(hits.every(row=>row.actionId==='auto-burst-a0'&&row.skill.formIndex===2)).toBe(true);
    const dag=projectHitOrigins(a,hits[0].selection,'all');
    expect(dag.nodes).toEqual(expect.arrayContaining([expect.objectContaining({kind:'action',fields:expect.objectContaining({actionId:'auto-burst-a0'})})]));
    expect(dag.nodes.find(row=>row.kind==='action')?.fields.actionId).not.toBe('a0');
    const castIds=dag.nodes.filter(node=>node.kind==='cast').map(node=>node.fields.actionId);
    expect(castIds).toEqual(['auto-burst-a0','a0']);

    const selection=findHit(b,row=>row.timeMs===1240);
    const detail=projectHitDetail(b,selection);
    expect(detail.context).toMatchObject({actionId:'a0',source:{kind:'summon',ownerActorId:'actor-108002'},skill:{id:48006101},
      damageMode:'direct',damageModeLabel:'直伤',elementKey:'water',elementLabel:'水'});
    expect(detail.result.applied.raw).toBe(187);
    const graph=projectHitOrigins(b,selection);
    const summon=graph.nodes.find(row=>row.kind==='summon');
    expect(summon).toMatchObject({timeMs:520,fields:{skillId:48006101}});
    expect(graph.edges).toEqual(expect.arrayContaining([
      expect.objectContaining({from:graph.rootId,to:summon.id,relation:'carriedBy'}),
      expect.objectContaining({from:summon.id,relation:'spawnedBy'}),
    ]));
  });

  it('shows the seeded shield and lethal chronology while keeping the post-kill formula',()=>{
    const index=indexes[2];
    const expected=[
      [260,0,0,'shield-absorbed'],[520,376,376,'partial-shield'],
      [620,124,688,'first-lethal'],[1000,0,null,'post-kill'],
    ];
    for(const [at,hp,remaining,kind] of expected){
      const detail=projectHitDetail(index,findHit(index,row=>row.timeMs===at));
      expect(detail.result).toMatchObject({applied:{raw:hp},settlementKind:kind,crit:{mode:'seed',seed:12345}});
      expect(detail.settlement.find(row=>row.id==='before-shield').value.raw).toBe(at===1000?413:688);
      expect(detail.settlement.find(row=>row.id==='after-shield')?.value.raw??null).toBe(remaining);
      expect(keysOf(detail)).toContain('native-base-formula');
      expect(detail.result.comparison.critical.raw).toBeNull();
      expect(detail.result.comparison.nonCritical.raw).toBe(hp);
    }
    const lethal=projectHitDetail(index,findHit(index,row=>row.timeMs===620));
    expect(lethal.settlement.find(row=>row.id==='target-hp')).toMatchObject({before:{raw:124},value:{raw:0}});
    const first=projectHitDetail(index,findHit(index,row=>row.timeMs===260));
    expect(first.settlement.find(row=>row.id==='shield-absorbed')).toMatchObject({
      before:1000,after:312,shieldBefore:1000,shieldAfter:312,summary:'护盾 1,000 → 312',
    });
    const partial=projectHitDetail(index,findHit(index,row=>row.timeMs===520));
    expect(partial.settlement.find(row=>row.id==='shield-absorbed')).toMatchObject({
      before:312,after:0,summary:'护盾 312 → 0',
    });
    expect(first.result.crit).toMatchObject({randomRaw:5827,chanceRaw:500,decision:'non-critical'});
    expect(first.baseRows.find(row=>row.id==='skill-multiplier').value).toMatchObject({
      availability:'known',unit:'basis-points',evidenceRef:{field:'skillMultiplierBasisPoints'},
    });
    expect(flatRows(first.baseRows).find(row=>row.id==='formulaId').value.raw).toBe(2);
  });

  it('reads expected multiplier and both self modifiers without partitioning damage again',()=>{
    const index=indexes[3];
    const detail=projectHitDetail(index,makeSelection(index,index.hpEntries[0]));
    expect(detail.result).toMatchObject({applied:{raw:345},critMode:'expected',decision:'expected',
      comparison:{critical:{raw:null},nonCritical:{raw:null}}});
    const ordinary=detail.steps.find(row=>row.stepKind==='ordinary-critical');
    expect(ordinary.factor.raw).toBeCloseTo(1.025,7);
    expect(detail.result.crit.critical).toBeNull();
    const selection=findHit(index,h=>h.calculationTrace?.find(step=>step.name==='general')?.bucketInputs
      ?.filter(input=>input.providerKey==='hero:101010'&&input.attributeId===21).length===2);
    const modifiers=projectHitDetail(index,selection).steps.find(row=>row.stepKind==='general').inputs;
    const own=modifiers.filter(input=>input.providerKey==='hero:101010');
    expect(own.map(input=>input.value.raw).sort((a,b)=>a-b)).toEqual([300,2000]);
    expect(own.every(input=>input.value.unit==='basis-points')).toBe(true);
    const graph=projectHitOrigins(index,selection,'all');
    const timeMs=index.bySnapshotIndex.get(selection.snapshotIndex).snapshot.timeMs;
    const increase=graph.nodes.find(node=>node.kind==='modifier'&&node.fields.attributeId===21&&node.fields.raw===300);
    expect(increase).toMatchObject({title:'怀疑',timeMs,timeLabel:`读取 ${(timeMs/1000).toFixed(3)}s`,subtitle:'伤害增幅 +3%',
      fields:{value:'+3%',raw:300,readAtMs:timeMs},recordRef:{table:'snapshots',index:selection.snapshotIndex,field:'bucketInputs'}});
    expect(graph.nodes.some(node=>node.kind==='staticSource')).toBe(false);
    expect(graph.availableFilters.find(row=>row.id==='modifiers')).toMatchObject({label:'战斗修正',disabled:false});
  });

  it('records native factors and skill coefficients on the Summer spear axis',async()=>{
    const options=makeOptions({id:109002,keys:[12,10,1,1,10,1,1,13,10],
      times:[0,1800,5200,6360,7440,10840,12000,13080,17660],extra:{grade:0,characterLevel:50,skillLevel:1}});
    const result=await runtime({kind:'cn-planning',bossScope:true,resultMode:'full',options});
    expect(result.ok,result.error).toBe(true);
    const index=getCnHitIndex(result.report,'summer-factors');
    for(const [timeMs,elementId,basisPoints,generalFactor] of [[4540,109002339,2600,1],
      [9940,109002339,2600,Math.fround(1.004)],[4380,109002377,26000,1],[20240,109002439,65000,Math.fround(1.008)]]){
      const selection=findHit(index,row=>row.timeMs===timeMs&&row.elementId===elementId);
      const detail=projectHitDetail(index,selection);
      const trace=result.report.snapshots[selection.snapshotIndex].calculationTrace;
      expectRecordedFactors(detail,trace);
      expect(detail.context.skill.level).toBe(4);
      expect(detail.baseRows.find(row=>row.id==='skill-multiplier').value).toMatchObject({
        availability:'known',unit:'basis-points',raw:basisPoints,
      });
      expect(detail.steps.find(step=>step.stepKind==='general').factor.raw).toBe(generalFactor);
    }
  });

  it('names both executed 10101042 forms in the ledger and on their action and cast nodes',()=>{
    const index=indexes[4];
    for(const [formIndex,variantName] of [[0,'特殊重击'],[1,'强化特殊重击']]){
      const life=index.report.mainSkillLifecycles.find(row=>row.controlId===10101042&&row.formIndex===formIndex);
      expect(life).toBeDefined();
      const hit=index.hpEntries.find(entry=>entry.snapshot.actionId===life.actionId&&entry.snapshot.sourceIdentity?.skillId===10101042);
      expect(hit).toBeDefined();
      const selection=makeSelection(index,hit);
      const expectedName=`${variantName} · 画扇春`;
      expect(projectHitDetail(index,selection).context).toMatchObject({variantName,familyName:'画扇春',
        skill:{name:expectedName,formIndex}});
      const graph=projectHitOrigins(index,selection,'production');
      for(const kind of ['action','cast']){
        expect(graph.nodes.find(node=>node.kind===kind&&node.fields.actionId===life.actionId))
          .toMatchObject({title:expectedName,subtitle:'画扇春',fields:{variantName,familyName:'画扇春'}});
      }
    }
  });

  it.each([
    [0, 120, 0, '重击突刺'], [0, null, 1, '勇毅投枪'], [1, null, 2, '勇毅投枪'],
  ])('names Summer grade %i hold %s by the executed release form', async (grade, charge, formIndex, name) => {
    const result=await runtime({id:20,kind:'cn-planning',bossScope:true,resultMode:'full',
      options:makeOptions({id:109002,keys:[12,10],times:[0,1800],charges:[null,charge],extra:{grade}})});
    expect(result.ok,result.error).toBe(true);
    const index=getCnHitIndex(result.report,'summer');
    const rows=listActionHits(index,'a1').filter(row=>row.skill.id===10900241);
    expect(rows.length).toBeGreaterThan(0);
    for(const row of rows) {
      expect(row.skill).toMatchObject({name,formIndex,standardName:'重击'});
      const graph=projectHitOrigins(index,row.selection,'all');
      const hit=graph.nodes.find(node=>node.kind==='hit');
      const releaseAction=graph.nodes.find(node=>node.kind==='action'&&node.fields.skillId===10900241);
      const releaseCast=graph.nodes.find(node=>node.kind==='cast'&&node.fields.skillId===10900241);
      const rootCast=graph.nodes.find(node=>node.kind==='cast'&&node.fields.actionId==='a1');
      const starSkill=graph.nodes.find(node=>node.kind==='cast'&&node.fields.actionId==='a0');
      expect(releaseAction?.title).toBe(name);
      expect(releaseCast?.title).toBe(name);
      expect(rootCast?.title).toMatch(/^重击/u);
      expect(starSkill?.title).toBe('旋光');
      expect(graph.edges).toEqual(expect.arrayContaining([
        expect.objectContaining({from:hit.id,to:releaseAction.id,relation:'producedBy'}),
        expect.objectContaining({from:releaseAction.id,to:releaseCast.id,relation:'originCast'}),
        expect.objectContaining({from:releaseCast.id,to:rootCast.id,relation:'originCast'}),
        expect.objectContaining({from:rootCast.id,to:starSkill.id,relation:'originCast'}),
      ]));
      expect(graph.nodes.map(node=>node.title).join(' ')).not.toMatch(/重击\s*未蓄力|Skill\d|被动/u);
    }
  });

  it.each([101003,101007,101010,101014,103002,108001,109002,111001,112001,112002,199001])(
    'keeps the development heavy name out of the actual %i hit presentation', async characterId=>{
      const result=await runtime({id:21,kind:'cn-planning',bossScope:true,resultMode:'full',
        options:makeOptions({id:characterId,keys:characterId===103002?[10,1]:[10],
          times:[0,3500],extra:{grade:0}})});
      expect(result.ok,result.error).toBe(true);
      const index=getCnHitIndex(result.report,'heavy');
      expect(result.report.planningAdapter.actionPresentations[characterId*100+10].name).toMatch(/^Skill/u);
      expect(result.report.mainSkillLifecycles).toContainEqual(expect.objectContaining({controlId:characterId*100+10}));
      const rows=listActionHits(index,characterId===103002?'a1':'a0');
      expect(rows.length).toBeGreaterThan(0);
      for(const row of rows){
        const graph=projectHitOrigins(index,row.selection,'all');
        const titles=[row.skill.name,...graph.nodes.map(node=>node.title)];
        expect(titles.filter(Boolean)).not.toContain('被动');
        expect(titles.filter(Boolean).join(' ')).not.toMatch(/重击\s*未蓄力|Skill\d/u);
      }
    });

  it.each([
    [107002,6,[13,10],[0,3620],[[10700210,1,'派生重击 · 生花']]],
    [107003,0,[12,10],[0,2120],[[10700310,1,'重击第二型 · 阿比快打']]],
    [107003,0,[1,1,1,10],[0,580,1160,1580],[[10700310,2,'重击第三型 · 阿比快打']]],
    [109001,0,[12,1],[0,680],[[10900143,0,'星鸣技追击 · 涌雷动之跃']]],
    [111001,0,[12,1,1,1],[0,1880,2740,4200],[
      [11100105,3,'追击第1段 · 疾风投羽'],[11100105,4,'追击第2段 · 疾风投羽'],[11100105,5,'追击第3段 · 疾风投羽'],
    ]],
    [112002,0,[1,1,1,10],[0,200,620,2120],[[11200210,1,'派生重击 · 慈爱的惩戒']]],
    [112002,0,[12,10],[0,920],[[11200210,3,'派生重击 · 慈爱的惩戒']]],
    [199001,0,[12,1],[0,900],[[19900101,1,'突刺 · 跃动之星']]],
    [199002,0,[12,1],[0,920],[[19900201,1,'突刺 · 跃动之星']]],
    [199001,0,[1,1,1,1,10],[0,340,1040,1900,2580],[[19900110,1,'派生重击 · 跃动之星']]],
    [199002,0,[1,1,1,1,10],[0,340,1000,1840,2480],[[19900210,1,'派生重击 · 跃动之星']]],
  ])('names the actual derived controls for %i at grade %i', async (id,grade,keys,times,forms)=>{
    const result=await runtime({id:22,kind:'cn-planning',bossScope:true,resultMode:'full',
      options:makeOptions({id,keys,times,extra:{grade}})});
    expect(result.ok,result.error).toBe(true);
    const index=getCnHitIndex(result.report,`derived-${id}`);
    for(const [controlId,formIndex,name] of forms){
      const life=result.report.mainSkillLifecycles.find(row=>row.controlId===controlId&&row.formIndex===formIndex);
      expect(life).toBeDefined();
      const hit=listActionHits(index,life.actionId).find(row=>row.skill.controlId===controlId&&row.skill.formIndex===formIndex);
      expect(hit).toBeDefined();
      expect(hit.skill.name).toBe(name);
      expect(projectHitDetail(index,hit.selection).context.skill).toMatchObject({name,controlId,formIndex});
      const graph=projectHitOrigins(index,hit.selection,'all');
      for(const kind of ['action','cast'])
        expect(graph.nodes.find(row=>row.kind===kind&&row.fields.actionId===life.actionId)?.title).toBe(name);
      expect(graph.nodes.map(row=>row.title).some(title=>/^(?:被动$|skill|\p{Nd}+$)/iu.test(title))).toBe(false);
    }
  });

  it.each([[199001,199002],[199002,199001]])('locates shared HUIYING for %i then %i by the actual source segment',async(first,second)=>{
    const report=await travelerReport(first,second,[
      [first,12,0],[first,1,960],[first,'switch',9000],[second,12,10000],[second,1,11000],[second,1,26000],
    ]);
    const actions=['a1','a4','a5'];
    const states=huiyingStates(report,actions);
    expect(states.map(node=>node.fields.operation)).toEqual(expect.arrayContaining(['apply','refresh']));
    for(const node of states){
      const matches=report.timelineOverlays.buffBars.filter(bar=>bar.id===node.locator.id||
        bar.instanceId===node.locator.id||bar.applicationId===node.locator.id);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        instanceId:node.fields.instanceId,targetId:node.fields.targetId,
        actionId:node.fields.actionId,sourceActorId:node.fields.sourceActorId,startMs:node.locator.timeMs,
      });
    }

    const refresh=states.find(node=>node.fields.operation==='refresh');
    const sample=report.timelineOverlays.buffBars.find(bar=>bar.id===refresh.locator.id);
    const without=report.timelineOverlays.buffBars.filter(bar=>bar.id!==sample.id);
    for(const replacement of [
      [],
      [{...sample,targetId:'actor-101003'}],
      [{...sample,sourceSkillId:first*100+12}],
      [sample,{...sample,id:'ambiguous-bar'}],
      [sample,{...sample,startMs:34000,endMs:35000}],
    ]){
      const remapped=huiyingStates({...report,timelineOverlays:{...report.timelineOverlays,
        buffBars:[...without,...replacement]}},actions).find(node=>node.id===refresh.id);
      expect(remapped?.locator?.id).toBe(refresh.fields.instanceId);
    }
  });

  it('locates a same-caster refresh within its continuous HUIYING segment',async()=>{
    const first=199001,second=199002;
    const chain=[[1,0],[1,340],[1,1040],[1,1900],[10,2580]];
    const report=await travelerReport(first,second,[
      ...chain.map(([skill,ms])=>[first,skill,ms]),
      ...chain.map(([skill,ms])=>[first,skill,ms+6400]),
      [first,'switch',16500],[second,12,17500],[second,1,18500],[second,1,35000],
    ],45000);
    const intermediate=huiyingStates(report,['a4','a9','a12','a13'])
      .filter(node=>node.fields.operation==='refresh'&&node.fields.actionId==='a9');
    expect(intermediate.length).toBeGreaterThan(0);
    for(const node of intermediate){
      expect(node.locator.timeMs).toBe(8980);
      expect(report.timelineOverlays.buffBars.find(bar=>bar.id===node.locator.id)).toMatchObject({
        instanceId:node.fields.instanceId,targetId:node.fields.targetId,sourceActorId:'actor-199001',actionId:'a4',
        sourceSkillId:19900110,startMs:2580,endMs:17500,refreshTimesMs:[8980],
      });
    }
  });

  it('renders base-minimum-only wind, light and true damage without inventing steps or mark packs',()=>{
    const index=indexes[4];
    for(const elementId of [796,951,997,996]){
      const selection=findHit(index,h=>h.elementId===elementId);
      const detail=projectHitDetail(index,selection);
      expect(detail.baseRows).toEqual(expect.arrayContaining([expect.objectContaining({label:'基础伤害（保底后）'})]));
      expect(keysOf(detail)).toContain('base-minimum');
      expect(keysOf(detail)).not.toContain('native-base-formula');
      expect(keysOf(detail)).not.toContain('ordinary-critical');
      expect(detail.result.decision).toBe('not-applicable');
      expect(detail.context.element).toBe(elementId===796?'wind':'light');
      expect(detail.context).toMatchObject({elementKey:elementId===796?'wind':'light',elementLabel:elementId===796?'风':'光',
        damageMode:elementId===996?'real':'overdrive',damageModeLabel:elementId===996?'真伤':'超限'});
      const graph=projectHitOrigins(index,selection,'all');
      if(elementId===951){
        expect(graph.edges.some(edge=>edge.relation==='causedBy')).toBe(true);
        expect(graph.nodes.find(row=>row.fields.acquisitionId)?.fields.actionId).toBe('a8');
      } else {
        expect(graph.edges.some(edge=>edge.relation==='consumedMark'||edge.relation==='causedBy')).toBe(false);
      }
      if(elementId===996){
        expect(detail.context.damageMode).toBe('real');
        expect(keysOf(detail)).not.toContain('unified-defense');
        expect(keysOf(detail).indexOf('hit-location')).toBeLessThan(keysOf(detail).indexOf('mastery'));
      }
    }
    const wind=projectHitDetail(index,findHit(index,h=>h.elementId===796));
    expect(wind.baseRows[0].value.raw).toBeCloseTo(1078.56,2);
    const panel=flatRows(wind.baseRows).find(row=>row.id==='panel');
    expect(panel.value.raw).toBe(963);
    expect(panel.children.map(row=>row.value.raw)).toEqual([930,0,33]);
    expect(panel.inputs.filter(row=>row.attributeId===1).map(row=>row.value.raw).sort((a,b)=>a-b)).toEqual([32,47,56,795]);
    expect(panel.inputs.filter(row=>row.attributeId===2001).reduce((sum,row)=>sum+row.value.raw,0)).toBe(33);
  });

  it('keeps E combat origins and removes all cultivation nodes from every E root',()=>{
    const index=indexes[4];
    const selection=findHit(index,hit=>hit.elementId===101010130);
    const detail=projectHitDetail(index,selection);
    expect(detail.context).toMatchObject({elementKey:'wind',elementLabel:'风',damageMode:'direct',damageModeLabel:'直伤'});
    expect(listActionHits(index,detail.context.actionId).find(row=>row.selection.snapshotIndex===selection.snapshotIndex))
      .toMatchObject({elementKey:'wind',elementLabel:'风',damageMode:'direct',damageModeLabel:'直伤'});
    expect(projectHitDetail(index,findHit(index,hit=>hit.elementId===101010165)).context)
      .toMatchObject({elementKey:'fire',elementLabel:'火',damageMode:'direct'});
    const relations=new Set();
    let maxNodes=0,maxEdges=0;
    for(const entry of index.hpEntries){
      const graph=projectHitOrigins(index,makeSelection(index,entry),'all');
      expect(graph.nodes.every(node=>node.kind!=='staticSource'||node.title==='创建时属性快照')).toBe(true);
      expect(graph.edges.some(edge=>edge.relation==='equippedBy')).toBe(false);
      for(const edge of graph.edges)relations.add(edge.relation);
      maxNodes=Math.max(maxNodes,graph.nodes.length);
      maxEdges=Math.max(maxEdges,graph.edges.length);
    }
    expect([...relations]).toEqual(expect.arrayContaining(['producedBy','originCast','bulletFrom','modifiedBy','providedBy','ownedBy','causedBy','stackedBy']));
    expect(maxNodes).toBeLessThan(55);
    expect(maxEdges).toBeLessThan(94);
    const {byDamageMode,byElement}=projectCnDamageComposition(index);
    console.log('E combat origins and damage',JSON.stringify({nodes:maxNodes,edges:maxEdges,byDamageMode,byElement}));
  });

  it('keeps the pet hit independent and rejects old results for a 0 SP R',async()=>{
    const index=indexes[3];
    const selection=findHit(index,h=>h.timeMs===1340&&h.actionId==null&&h.skillId===504004);
    const detail=projectHitDetail(index,selection);
    expect(detail.context).toMatchObject({actionId:null,source:{kind:'pet',ownerActorId:actorId},skill:{id:504004},
      elementKey:'wind',elementLabel:'风',damageMode:'direct',damageModeLabel:'直伤'});
    expect(detail.result.applied.raw).toBe(18);
    const dag=projectHitOrigins(index,selection,'all');
    expect(dag.nodes.some(row=>row.kind==='action')).toBe(false);
    expect(dag.edges.some(edge=>edge.relation==='ownedBy')).toBe(true);
    expect(listActionHits(index,null).some(row=>row.selection.snapshotIndex===selection.snapshotIndex)).toBe(true);
    const old=indexes[5];
    const failure=await runtime({id:'F+',kind:'cn-planning',bossScope:true,resultMode:'full',
      options:makeOptions({...fixtures[5],keys:seq.slice(0,9),times:times.slice(0,9)})});
    expect(failure).toMatchObject({ok:false,error:expect.stringContaining('CN insufficient SP for action a8')});
    expect(getCnHitIndex(failure.report,'F+')).toBeNull();
    expect(listActionHits(old,'a8')).toEqual([]);
    expect(projectHitDetail(old,{...makeSelection(old,old.hpEntries[0]),reportRevision:'F+'}).status).toBe('stale');
  });

  it('measures sample E without cloning reports and reports cold per-root cost',()=>{
    const report=reports[4],samples={index:[],detail:[],dag:[],composition:[]};
    const clone=vi.spyOn(globalThis,'structuredClone');
    let nodes=0,edges=0;
    try {
      for(let i=0;i<60;i++){
        let t=performance.now();
        const index=getCnHitIndex(report,`measure-${i}`);
        samples.index.push(performance.now()-t);
        const selection=findHit(index,hit=>hit.elementId===796);
        t=performance.now();
        expect(projectHitDetail(index,selection).result.applied.raw).toBeGreaterThan(0);
        samples.detail.push(performance.now()-t);
        t=performance.now();
        const graph=projectHitOrigins(index,selection,'all');
        samples.dag.push(performance.now()-t);
        nodes=graph.nodes.length;edges=graph.edges.length;
        t=performance.now();
        expect(projectCnDamageComposition(index).totalDamage).toBe(124469);
        samples.composition.push(performance.now()-t);
      }
      expect(clone).not.toHaveBeenCalled();
    }finally{clone.mockRestore();}
    const metrics=Object.fromEntries(Object.entries(samples).map(([k,v])=>{
      v.sort((a,b)=>a-b);
      return [k,[v[Math.ceil(v.length*.5)-1],v[Math.ceil(v.length*.95)-1]].map(n=>Number(n.toFixed(3)))];
    }));
    console.log('E P50/P95 ms',JSON.stringify({bytes:Buffer.byteLength(JSON.stringify(report)),...metrics,nodes,edges}));
  });
});

function frame(hitKey,timeMs,extra={}) {
  return {hitKey,timeMs,trackKey:HP,targetId:'target',actionId:'a',actorId,
    before:{enemyHp:{currentValue:100}},after:{enemyHp:{currentValue:90}},
    calculationTrace:[{name:'base-minimum',value:10}],...extra};
}
const delta=(hit,damage=10)=>({trackKey:HP,hitKey:hit.hitKey,timeMs:hit.timeMs,actionId:hit.actionId,actorId,
  ...(hit.targetId!=null?{targetId:hit.targetId}:{}),delta:damage});
const attribution=(hit,final=10)=>({hitKey:hit.hitKey,actionId:hit.actionId,targetId:hit.targetId,selfKey:'hero:101010',self:final,final,ext:[]});
function deepFreeze(obj){
  if(obj&&typeof obj==='object'&&!Object.isFrozen(obj)){
    for(const child of Object.values(obj))deepFreeze(child);
    Object.freeze(obj);
  }
  return obj;
}

describe('read-only joins and bounded origin graphs',()=>{
  it('uses elemental tags and explicit calculator evidence with unknown and conflicting inputs kept visible',()=>{
    const expected=[['physical','物理'],['fire','火'],['wind','风'],['earth','地'],['wood','木'],['ice','冰'],
      ['water','水'],['thunder','雷'],['light','光'],['dark','暗']];
    const snapshots=expected.map((_,i)=>frame('typed-'+i,i,{
      calculationBreakdown:{propertyTags:{tags:[22,30+i,301,0]}},sourceIdentity:{damageMode:'normal'},
    })).concat([
      frame('step-wind',10,{calculationTrace:[{name:'element',stepContext:{elementType:2,damageType:10}}]}),
      frame('untagged',11,{sourceIdentity:{tags:[0,22,301]}}),
      frame('conflict',12,{sourceIdentity:{tags:[32,38]}}),
    ]);
    const index=getCnHitIndex({snapshots},'typed');
    const details=index.hpEntries.map(entry=>projectHitDetail(index,makeSelection(index,entry)).context);
    expect(details.slice(0,10).map(row=>[row.elementKey,row.elementLabel])).toEqual(expected);
    expect(details.slice(0,10).every(row=>row.damageMode==='direct'&&row.damageModeLabel==='直伤')).toBe(true);
    expect(details[10]).toMatchObject({elementKey:'wind',damageMode:'overdrive'});
    expect(details.slice(11).map(row=>[row.elementKey,row.damageMode,row.damageModeLabel]))
      .toEqual([[null,null,'未归类'],[null,null,'未归类']]);
  });

  it('partitions applied damage by explicit owner without merging pets across characters or reallocating buffs',()=>{
    const other='actor-112002';
    const body=frame('body',1,{sourceIdentity:{tags:[32],damageType:1}});
    const pet=frame('pet',2,{actorId:'pet-runtime',actionId:null,
      sourceIdentity:{nativePetInstanceId:'pet-runtime',tags:[31],damageMode:'overlimit'}});
    const summon=frame('summon',3,{actorId:'summon-runtime',
      sourceIdentity:{summonedItemInstanceId:'summon-runtime',tags:[38],damageType:6}});
    const unassigned=frame(null,4,{actorId:null,actionId:null,
      before:{enemyHp:{currentValue:11}},after:{enemyHp:{currentValue:9}}});
    const zero=frame('zero',5,{actorId:other,sourceIdentity:{tags:[39],damageType:6}});
    const missing=frame('missing',6,{actorId:other,before:null,after:null});
    const report=deepFreeze({snapshots:[body,pet,summon,unassigned,zero,missing,{...body,trackKey:'enemyToughnessDamage'}],
      deltas:[delta(body,30),{...delta(pet,12),actorId:pet.actorId},{...delta(zero,0),actorId:other}],
      damageAttribution:{hits:[{...attribution(body,31),self:11,ext:[{value:20,providerKey:'hero:112002'}]},attribution(summon,9)]},
      nativePets:{instances:[{instanceId:'pet-runtime',ownerActorId:actorId}]},
      summonedItems:[{instanceId:'summon-runtime',actorId:other}],
      playerSwitchState:{roster:[{actorId,displayName:'涂山小玉'},{actorId:other,displayName:'艾妮丝'}]},
    });
    const index=getCnHitIndex(report,'composition');
    const result=projectCnDamageComposition(index);
    expectConservation(result,53,5);
    expect(result).toMatchObject({scope:'team',attributionBasis:'owner-actor',unavailableHitCount:1,actorOptions:[
      {id:null,label:'全队',totalDamage:53},{id:actorId,label:'涂山小玉',totalDamage:42},
      {id:other,label:'艾妮丝',totalDamage:9},{id:'unassigned',label:'归属未记录',totalDamage:2},
    ]});
    expect(result.byElement).toEqual(expect.arrayContaining([expect.objectContaining({key:'dark',damage:0,share:0,hitCount:1}),
      expect.objectContaining({key:'unknown',damage:2,hitCount:1})]));
    const selected=projectCnDamageComposition(index,{actorId:other});
    expectConservation(selected,9,2);
    expect(selected).toMatchObject({scope:'actor',actorId:other,unavailableHitCount:1});
    expect(selected.actorOptions).toBe(result.actorOptions);
    expect(projectCnDamageComposition(index)).toBe(result);
    expect([result,result.actorOptions,...result.actorOptions,result.byElement,...result.byElement].every(Object.isFrozen)).toBe(true);
    getCnHitIndex(report,'replacement');
    expect(projectCnDamageComposition(index)).toBeNull();
  });

  it('returns candidates for duplicate HP keys and joins only target-bound rows',()=>{
    const first=frame('same',100),second=frame('same',100,{targetId:'other'});
    const report={snapshots:[{...first,trackKey:'enemyToughnessDamage'},first,second],deltas:[delta(first,16),delta(second,7)],
      damageAttribution:{hits:[attribution(first,16),attribution(second,7)]}};
    const index=getCnHitIndex(report,'duplicates');
    const incomplete={reportRevision:'duplicates',trackKey:HP,hitKey:'same'};
    expect(projectHitDetail(index,incomplete)).toMatchObject({status:'ambiguous',candidates:[
      {selection:{targetId:'target',snapshotIndex:1}},{selection:{targetId:'other',snapshotIndex:2}},
    ]});
    expect(projectHitOrigins(index,incomplete).status).toBe('ambiguous');
    expect(projectHitDetail(index,{...incomplete,targetId:'other'}).result.applied.raw).toBe(7);
    expect(projectHitDetail(index,{...incomplete,snapshotIndex:1}).result.applied.raw).toBe(16);
    expect(projectHitDetail(index,{...incomplete,targetId:'other',snapshotIndex:1}).status).toBe('missing');
    expect(projectHitDetail(index,{...incomplete,snapshotIndex:0}).status).toBe('missing');
    expect(projectHitDetail(index,{...incomplete,snapshotIndex:1,actorId:'actor-112002'}).status).toBe('missing');
    expect(projectHitDetail(index,{...incomplete,snapshotIndex:1,actionId:'another'}).status).toBe('missing');

    const unbound=getCnHitIndex({snapshots:[first,second],deltas:[{...delta(first),targetId:null}]},'unbound');
    expect(projectHitDetail(unbound,makeSelection(unbound,unbound.hpEntries[0])).result.applied.raw).toBeNull();
    const repeated=getCnHitIndex({snapshots:[first,{...first}],deltas:[delta(first)]},'repeated');
    expect(projectHitDetail(repeated,makeSelection(repeated,repeated.hpEntries[0])).status).toBe('partial');
    expect(projectHitDetail(repeated,makeSelection(repeated,repeated.hpEntries[0])).result.applied.raw).toBeNull();
  });

  it('degrades historical reports and never reuses selections across publication revisions',()=>{
    const hit=frame('older',0,{targetId:undefined,calculationTrace:undefined,calculationBreakdown:{baseMinimum:9,world:9}});
    const report=deepFreeze({snapshots:[hit],deltas:[delta(hit,0)]});
    const before=JSON.stringify(report);
    const old=getCnHitIndex(report,'old'),selection=makeSelection(old,old.hpEntries[0]);
    const detail=projectHitDetail(old,selection);
    expect(detail).toMatchObject({status:'partial',context:{frame:0,target:{id:null}},result:{applied:{raw:0,availability:'known'}}});
    expect(detail.warnings).toContain('没有记录本击的计算步骤顺序');
    expect(detail.baseRows).toEqual(expect.arrayContaining([expect.objectContaining({label:'基础伤害（保底后）'})]));
    expect(detail.baseRows.find(row=>row.id==='skill-multiplier').value).toMatchObject({raw:null,unit:'ratio',availability:'missing'});
    expect(detail.steps.every(step=>step.factor.availability==='missing'&&step.factor.raw==null)).toBe(true);
    expect(projectHitDetail(old,selection)).toEqual(detail);
    expect(projectHitOrigins(old,selection)).toEqual(projectHitOrigins(old,selection));
    const next=getCnHitIndex(report,'new');
    expect(next).not.toBe(old);
    expect(projectHitDetail(old,selection).status).toBe('stale');
    expect(projectHitDetail(next,selection).status).toBe('stale');
    expect(listActionHits(old,'a')).toEqual([]);
    expect(JSON.stringify(report)).toBe(before);
    expect(next.hpEntries[0].snapshot).toBe(hit);
  });

  it('makes settlement conflicts explicit, reads only recorded factors and respects count shields and HP floors',()=>{
    const hit=frame('exact',100,{calculationTrace:[
      {name:'world',value:100},{name:'miscellaneous',value:20},{name:'break',value:40,factor:2},
      {name:'hp-settlement',damageBeforeAbsorption:40,shieldAbsorbed:20,value:10},
      {name:'source-mercy-hp-floor',hpBefore:11,value:10},
      {name:'recorded-impact-settlement',generatedBeforeShield:40,calculatedAppliedDamage:10},
    ]});
    const index=getCnHitIndex({
      snapshots:[hit],deltas:[delta(hit,8)],damageAttribution:{hits:[attribution(hit,10)]},
      enemyShields:{history:[{hitKey:'exact',timeMs:100,targetId:'target',requestedDamage:40,remainingDamage:20,countShieldBlocked:true}]},
    },'conflict');
    const detail=projectHitDetail(index,makeSelection(index,index.hpEntries[0]));
    expect(detail.status).toBe('partial');
    expect(detail.warnings).toContain('结算记录不一致');
    expect(detail.attribution).toMatchObject({self:10,final:10,canTotal:false,availability:'unverified'});
    expect(detail.result).toMatchObject({delta:{raw:8},attributionFinal:{raw:10},applied:{raw:8,availability:'unverified'},settlementKind:'count-shield'});
    expect(detail.settlement.map(row=>row.id)).toEqual(['before-shield','shield-absorbed','after-shield','hp-floor','target-hp','recorded-reference','applied']);
    expect(detail.settlement.find(row=>row.id==='shield-absorbed')).toMatchObject({before:null,after:null,summary:null});
    expect(detail.steps.map(row=>row.factor.raw)).toEqual([null,null,2]);
  });

  it('takes shield balances from the changed shield instances or recorded scalar values',()=>{
    const hit=frame('shields',100);
    const base={hitKey:hit.hitKey,timeMs:100,requestedDamage:70,remainingDamage:20};
    const countShield={id:'count',remaining:2};
    const read=fields=>{
      const index=getCnHitIndex({snapshots:[hit],deltas:[delta(hit)],enemyShields:{history:[{...base,...fields}]}},'shields');
      return projectHitDetail(index,makeSelection(index,index.hpEntries[0])).settlement.find(row=>row.id==='shield-absorbed');
    };
    expect(read({remainingBefore:100,remainingAfter:50})).toMatchObject({before:100,after:50,summary:'护盾 100 → 50'});
    expect(read({before:[countShield,{id:'hp',remaining:50}],after:[countShield,{id:'hp',remaining:0}]}))
      .toMatchObject({before:50,after:0,summary:'护盾 50 → 0'});
    expect(read({before:[countShield,{id:'hp',remaining:50}],after:[countShield]}))
      .toMatchObject({before:null,after:null,summary:null});
  });

  it('keeps an unknown modifier read time distinct from a pre-battle source',()=>{
    for(const [timeMs,timeLabel] of [[18760,'读取 18.760s'],[null,'时刻未记录']]){
      const hit=frame('read',timeMs,{calculationTrace:[{name:'general',bucketInputs:[
        {attributeId:21,bucket:'dynamicExtra',value:300},
      ]}]});
      const index=getCnHitIndex({snapshots:[hit],deltas:[delta(hit)]},'read');
      const graph=projectHitOrigins(index,makeSelection(index,index.hpEntries[0]),'modifiers');
      expect(graph.nodes.find(row=>row.kind==='modifier')).toMatchObject({
        timeMs,timeLabel,subtitle:'伤害增幅 +3%',fields:{readAtMs:timeMs,raw:300,value:'+3%'},
        recordRef:{table:'snapshots',index:0,stepOrdinal:0,inputOrdinal:0,field:'bucketInputs'},
        evidence:[{raw:300,unit:'basis-points'}],
      });
    }
  });

  it('does not assume same-tick zero is post-kill without comparable native order and ignores a mismatched lethal locator',()=>{
    const lethal=frame('kill',500,{before:{enemyHp:{currentValue:10}},after:{enemyHp:{currentValue:0}}});
    const zero=frame('zero',500,{before:{enemyHp:{currentValue:0}},after:{enemyHp:{currentValue:0}}});
    const build=(rows,firstLethal)=>getCnHitIndex({
      snapshots:rows,deltas:[delta(lethal),delta(zero,0)],damageAttribution:{hits:[attribution(lethal),attribution(zero,0)]},
      fixedBossMetrics:{singleBarKill:{firstLethal}},
    },'lethal');
    const proof={snapshotIndex:0,hitKey:'kill',targetId:'target',timeMs:500,beforeHp:10,afterHp:0,runtimeSequenceIndex:7};
    const initial=build([lethal,zero],proof);
    expect(projectHitDetail(initial,makeSelection(initial,initial.hpEntries[1])).result.settlementKind).toBeNull();
    const ordered=build([lethal,{...zero,runtimeSequenceIndex:8}],proof);
    expect(projectHitDetail(ordered,makeSelection(ordered,ordered.hpEntries[1])).result.settlementKind).toBe('post-kill');
    const wrong=build([lethal,{...zero,runtimeSequenceIndex:8}],{...proof,snapshotIndex:1});
    expect(projectHitDetail(wrong,makeSelection(wrong,wrong.hpEntries[1])).result.settlementKind).toBeNull();
  });

  const effect=(eventId,instanceId,timeMs,operation,stackBefore,stackAfter,extra={})=>({
    eventId,instanceId,instanceKey:'buffKey',effectId:'buff',targetId:actorId,sourceActorId:'provider',
    timeMs,operation,stackBefore,stackAfter,appliedToCalculators:true,...extra,
  });
  const mod={instanceKey:'buffKey',effectId:'buff',value:20,side:'attacker',attributeId:21,bucket:'dynamicExtra'};
  function graphOf(hit,effects,filter='all'){
    const index=getCnHitIndex({snapshots:[hit],deltas:[delta(hit)],effects:{buffLifecycles:effects}},'history');
    return projectHitOrigins(index,makeSelection(index,index.hpEntries[0]),filter);
  }

  it('joins only the active interval, leaves same-tick history unknown unless native order proves it and preserves bridge paths',()=>{
    const hit=frame('buffed',100,{calculationTrace:[{name:'general',value:10,bucketInputs:[mod]}]});
    const earlier=effect('old-apply','old',20,'apply',0,1);
    const expired=effect('old-end','old',30,'expiry',1,0);
    const apply=effect('new-apply','new',40,'apply',0,1);
    const stack=effect('new-stack','new',60,'stack',1,2);
    const atRead=effect('new-late','new',100,'stack',2,3);
    const later=effect('new-end','new',120,'expiry',3,0);
    const history=graphOf(hit,[earlier,expired,apply,stack,later],'history');
    expect(history.nodes.filter(node=>node.kind==='effectState').map(node=>node.fields.eventId)).toEqual(['new-stack','new-apply']);
    expect(history.edges.map(edge=>[edge.relation,edge.isBridge])).toEqual([
      ['modifiedBy',true],['providedBy',true],['previousState',false],
    ]);
    expect(history.availableFilters.find(row=>row.id==='history')).toMatchObject({directCount:1,bridgeCount:2,disabled:false});
    const ambiguous=graphOf(hit,[earlier,expired,apply,stack,atRead,later]);
    expect(ambiguous.nodes.some(row=>row.kind==='effectState')).toBe(false);
    const knownLater=graphOf({...hit,sourceSequencePath:[100,1]},[apply,stack,{...atRead,sourceSequencePath:[100,2]}]);
    expect(knownLater.nodes.filter(row=>row.kind==='effectState').map(row=>row.fields.eventId)).toEqual(['new-stack','new-apply']);
    const unknownHistory=graphOf(hit,[effect('same','new',60,'apply',0,1),stack]);
    expect(unknownHistory.edges.some(row=>row.relation==='previousState')).toBe(false);
    expect(graphOf(hit,[earlier,expired]).nodes.some(row=>row.kind==='effectState')).toBe(false);
    expect(graphOf({...hit,calculationTrace:[{name:'general',value:10,bucketInputs:[{...mod,side:'target'}]}]},[apply,stack])
      .nodes.some(row=>row.kind==='effectState')).toBe(false);
    expect(graphOf(frame('unrelated',100),[apply]).edges.some(row=>row.relation==='modifiedBy')).toBe(false);
  });

  it('requires an explicitly referenced effect to survive the read within its own interval',()=>{
    const hit=frame('explicit-effect',100,{sourceSequencePath:[10,5],
      calculationTrace:[{name:'general',bucketInputs:[{...mod,instanceId:'one',effectEventId:'start'}]}]});
    const start=effect('start','one',20,'apply',0,1);
    const close=effect('close','one',100,'remove',1,0);
    const otherClose=effect('other-close','two',100,'remove',1,0);
    for(const end of [close,{...close,operation:'expiry',sourceSequencePath:[10,3]}]){
      const graph=graphOf(hit,[start,end]);
      expect(graph).toMatchObject({status:'partial',warnings:['修正读取的效果状态未记录或无法定序']});
      expect(graph.nodes.find(node=>node.kind==='modifier')?.fields).toMatchObject({value:'+0.2%',raw:20});
      expect(graph.nodes.some(node=>node.kind==='effectState')).toBe(false);
    }
    for(const end of [{...close,sourceSequencePath:[10,6]},otherClose]){
      const graph=graphOf(hit,[start,end]);
      expect(graph.nodes.filter(node=>node.kind==='effectState').map(node=>node.fields.eventId)).toEqual(['start']);
      expect(graph.warnings).toEqual([]);
    }
  });

  it('keeps parallel relationships, merges evidence and refuses cycles or cross-target causality',()=>{
    const first=frame('first',50,{sourceIdentity:{causedByHitKey:'second'}});
    const second=frame('second',50,{sourceIdentity:{causedByHitKey:'first'}});
    const index=getCnHitIndex({
      snapshots:[first,second,frame('other',40,{targetId:'elsewhere'})],
      deltas:[delta(first),delta(second)],
      effects:{sourceDamageEvents:[{hitKey:'first',timeMs:50,causedByHitKey:'second'}]},
    },'cycle');
    const graph=projectHitOrigins(index,makeSelection(index,index.hpEntries[0]),'all');
    expect(graph.warnings).toContain('已省略循环来源关系');
    const causes=graph.edges.filter(row=>row.relation==='causedBy');
    expect(causes).toHaveLength(1);
    expect(causes[0].evidenceRef).toHaveLength(2);
    const parallel=graph.edges.filter(row=>row.from===graph.rootId&&row.to===graph.nodes.find(row=>row.kind==='entity').id);
    expect(new Set(parallel.map(row=>row.relation))).toEqual(new Set(['runtimeSource','ownedBy']));
    expect(new Set(graph.nodes.map(row=>row.id)).size).toBe(graph.nodes.length);

    const cross={...first,sourceIdentity:{causedByHitKey:'other'}};
    const targets=getCnHitIndex({snapshots:[cross,frame('other',40,{targetId:'elsewhere'})]},'cross-target');
    expect(projectHitOrigins(targets,makeSelection(targets,targets.hpEntries[0]),'all').edges.some(row=>row.relation==='causedBy')).toBe(false);
    const future=getCnHitIndex({snapshots:[first,{...second,timeMs:51}]},'future');
    expect(projectHitOrigins(future,makeSelection(future,future.hpEntries[0]),'all').edges.some(row=>row.relation==='causedBy')).toBe(false);
  });

  it('uses an explicit creation-snapshot cutoff for a summon and keeps a bare action association out of production',()=>{
    const creation={id:'created-panel',instanceId:'spawn',actorId,timeMs:50};
    const hit=frame('spawned-hit',100,{skillId:50,sourceIdentity:{summonedItemInstanceId:'spawn'},
      calculationTrace:[{name:'general',value:10,bucketInputs:[mod]},
        {name:'independent-creation-attributes',snapshotId:creation.id,timeMs:50}]});
    const start=effect('start','one',20,'apply',0,1);
    const later=effect('late','one',80,'stack',1,2);
    const index=getCnHitIndex({
      snapshots:[hit],deltas:[delta(hit)],summonedItems:[{instanceId:'spawn',actorId,actionId:'a',timeMs:50,skillId:50,attributeSnapshot:creation}],
      effects:{buffLifecycles:[start,later],independentAttributeSnapshots:[creation]},
      actions:[{id:'a',actorId,startMs:0,skillId:51}],
    },'creation');
    const graph=projectHitOrigins(index,makeSelection(index,index.hpEntries[0]),'all');
    expect(graph.nodes.filter(row=>row.kind==='effectState').map(row=>row.fields.eventId)).toEqual(['start']);
    expect(graph.nodes.find(row=>row.kind==='staticSource')).toMatchObject({title:'创建时属性快照',timeMs:50,
      timeLabel:'创建 0.050s',fields:{snapshotId:'created-panel'},recordRef:{table:'snapshots',stepOrdinal:1}});
    expect(graph.nodes.find(row=>row.kind==='modifier')).toMatchObject({timeMs:50,timeLabel:'读取 0.050s',fields:{readAtMs:50}});
    const bare=getCnHitIndex({snapshots:[frame('bare',100,{skillId:51})],actions:[{id:'a',actorId,startMs:0,skillId:51}]},'bare');
    expect(projectHitOrigins(bare,makeSelection(bare,bare.hpEntries[0]),'production').nodes).toHaveLength(1);
  });

  it('only follows explicit bullet and mark consumption identities',()=>{
    const hit=frame('source',100,{sourceIdentity:{bulletInstanceId:'child'}});
    const index=getCnHitIndex({
      snapshots:[hit],deltas:[delta(hit)],
      bulletSpawns:[{instanceId:'child',bornTimeMs:40,bulletId:12,parentBulletInstanceId:'parent'},
        {instanceId:'parent',bornTimeMs:10,bulletId:11}],
      effects:{
        commonMarkHits:[{hitKey:'source',timeMs:100,kind:'consumed',element:'wind',packId:'pack'}],
        consumePacks:[{id:'pack',timeMs:80,consumedCount:1,consumedEntries:[{acquisitionId:'one'}]}],
        commonMarks:[{id:'one',timeMs:60,element:'wind',amount:1}],
      },
    },'explicit');
    const selection=makeSelection(index,index.hpEntries[0]);
    const marks=projectHitOrigins(index,selection,'marks');
    expect(marks.edges.map(edge=>edge.relation)).toEqual(['producedBy','consumedMark','consumedMark']);
    expect(marks.nodes.some(row=>row.fields.acquisitionId==='one')).toBe(true);
    const bullets=projectHitOrigins(index,selection,'production');
    expect(bullets.edges.filter(edge=>edge.relation==='bulletFrom')).toHaveLength(2);
    expect(bullets.nodes.some(row=>row.fields.instanceId==='parent')).toBe(true);
  });

  it('retains the ordered cutoff across a same-tick bullet with no sequence',()=>{
    const hit=frame('ordered-hit',100,{sourceSequencePath:[5,1],sourceIdentity:{bulletInstanceId:'child'}});
    const child={instanceId:'child',bornTimeMs:100,bulletId:12,parentBulletInstanceId:'parent'};
    const parent={instanceId:'parent',bornTimeMs:100,bulletId:11};
    for(const [order,expected] of [[2,['child']],[0,['child','parent']]]){
      const index=getCnHitIndex({snapshots:[hit],bulletSpawns:[child,{...parent,sourceSequencePath:[5,order]}]},`cutoff-${order}`);
      const graph=projectHitOrigins(index,makeSelection(index,index.hpEntries[0]),'all');
      expect(graph.nodes.filter(node=>node.kind==='bullet').map(node=>node.fields.instanceId)).toEqual(expected);
      expect(graph.edges.filter(edge=>edge.relation==='bulletFrom')).toHaveLength(expected.length);
      expect(graph.warnings).toEqual(order===2?['来源事件发生在读取之后或时序不可比']:[]);
    }
  });

  it('uses the earlier read for an upstream bullet reached from two paths',()=>{
    const hit=frame('late-read',100,{sourceSequencePath:[5,5],
      sourceIdentity:{bulletInstanceId:'shared',causedByHitKey:'early-read'}});
    const early=frame('early-read',100,{sourceSequencePath:[5,1],sourceIdentity:{bulletInstanceId:'shared'}});
    const shared={instanceId:'shared',bornTimeMs:100,bulletId:12,parentBulletInstanceId:'parent'};
    const parent={instanceId:'parent',bornTimeMs:100,bulletId:11};
    for(const [order,expected] of [[2,['shared']],[0,['shared','parent']]]){
      const index=getCnHitIndex({snapshots:[hit,early],bulletSpawns:[shared,{...parent,sourceSequencePath:[5,order]}]},`shared-${order}`);
      const graph=projectHitOrigins(index,makeSelection(index,index.hpEntries[0]),'all');
      const bullets=graph.nodes.filter(node=>node.kind==='bullet');
      expect(bullets.map(node=>node.fields.instanceId)).toEqual(expected);
      expect(graph.edges.filter(edge=>edge.to===bullets[0].id&&edge.relation==='bulletFrom')).toHaveLength(2);
      expect(graph.warnings).toEqual(order===2?['来源事件发生在读取之后或时序不可比']:[]);
    }
  });

  it.each(['snapshots','deltas','nativePets.hitSources'])('cites hit identity from the actual %s row',table=>{
    const cause=frame('cause',80),hit=frame('child',100);
    const sourceIdentity={causedByHitKey:'cause',bulletInstanceId:'bullet',attackRatioBasisPoints:2500,
      skillLevel:3,levelSourceSkillId:42,overrideRowIds:[7],elementConfigId:99};
    const report={
      snapshots:[cause,table==='snapshots'?{...hit,sourceIdentity}:hit],
      deltas:table==='deltas'?[{...delta(hit),sourceIdentity}]:[],
      nativePets:{hitSources:table==='nativePets.hitSources'?[{...delta(hit),sourceIdentity}]:[]},
      bulletSpawns:[{instanceId:'bullet',bornTimeMs:80,bulletId:10}],
    };
    const index=getCnHitIndex(report,'identity-evidence'),selection=makeSelection(index,index.hpEntries[1]);
    const rowIndex=table==='snapshots'?1:0;
    const proof=field=>({table,index:rowIndex,field:field?`sourceIdentity.${field}`:'sourceIdentity'});
    const graph=projectHitOrigins(index,selection,'all');
    expect(graph.edges.find(edge=>edge.relation==='causedBy')?.evidenceRef).toEqual([proof('causedByHitKey')]);
    expect(graph.edges.find(edge=>edge.relation==='bulletFrom')?.evidenceRef).toEqual([proof('bulletInstanceId')]);
    const detail=projectHitDetail(index,selection);
    const multiplier=detail.baseRows.find(row=>row.id==='skill-multiplier');
    expect(multiplier.value).toMatchObject({raw:2500,evidenceRef:proof('attackRatioBasisPoints')});
    expect(multiplier.children.map(row=>row.value.evidenceRef)).toEqual([
      proof('skillLevel'),proof('levelSourceSkillId'),proof('overrideRowIds'),proof('elementConfigId'),
    ]);
    expect(detail.evidence).toContainEqual(proof());
  });

  it('caps each filtered graph without dangling edges and exposes all seven menu items',()=>{
    const hit=frame('large',100,{calculationTrace:[{name:'general',value:10,bucketInputs:Array.from({length:150},()=>mod)}]});
    const index=getCnHitIndex({snapshots:[hit],deltas:[delta(hit)]},'large');
    const selection=makeSelection(index,index.hpEntries[0]);
    const graph=projectHitOrigins(index,selection);
    expect(graph.nodes).toHaveLength(128);
    expect(graph.truncated).toBe(true);
    const ids=new Set(graph.nodes.map(row=>row.id));
    expect(graph.edges.every(row=>ids.has(row.from)&&ids.has(row.to))).toBe(true);
    expect(graph.availableFilters.map(row=>row.id)).toEqual(CN_HIT_ORIGIN_FILTERS.map(row=>row.id));
    expect(Object.keys(CN_HIT_ORIGIN_RELATIONS)).toHaveLength(16);
    expect(graph.availableFilters.find(row=>row.id==='modifiers')?.directCount).toBe(150);
    const history=projectHitOrigins(index,selection,'history');
    expect(history.nodes).toHaveLength(1);
    expect(history.availableFilters.find(row=>row.id==='history')).toMatchObject({disabled:true,disabledReason:'本击无记录'});
    expect(projectHitOrigins(index,selection,'all',2)).toMatchObject({truncated:true,nodes:expect.arrayContaining([expect.any(Object)])});
  });

  it('projects 35102511 derived names for 10900241 and 10101042 using the live snapshot id',()=>{
    const makeHit=(key,timeMs,actorId,skillId,controlId,formIndex)=>({
      hitKey:key,trackKey:HP,actorId,actionId:`act-${key}`,targetId:'enemy',timeMs,
      before:{enemyHp:{currentValue:100000}},after:{enemyHp:{currentValue:99500}},
      sourceIdentity:{skillId,controlId,formIndex},
      calculationTrace:[{name:'element',stepContext:{elementType:1}}],
    });
    const hits=[
      makeHit('s0',100,'actor-109002',10900241,10900241,0),
      makeHit('s1',200,'actor-109002',10900241,10900241,1),
      makeHit('x0',300,'actor-101010',10101042,10101042,0),
      makeHit('x1',400,'actor-101010',10101042,10101042,1),
    ];
    const report={
      identity:{build:'35102511',dataBuild:'35102511',sourceSnapshotId:'cn-pc-35102511-planning'},
      actions:[],
      snapshots:hits,
      deltas:hits.map(hit=>({hitKey:hit.hitKey,trackKey:HP,actorId:hit.actorId,actionId:hit.actionId,targetId:'enemy',timeMs:hit.timeMs,delta:500,sourceIdentity:hit.sourceIdentity})),
      planningAdapter:{actionPresentations:{10900241:{actionKind:'charged-attack',standardName:'重击'},10101042:{actionKind:'charged-attack',standardName:'重击'}}},
    };
    const index=getCnHitIndex(report,'live-derived-names');
    const nameOf=key=>projectHitDetail(index,findHit(index,row=>row.hitKey===key)).context.skill;
    expect(nameOf('s0')).toMatchObject({name:'重击突刺',variantName:'重击突刺'});
    expect(nameOf('s1')).toMatchObject({name:'勇毅投枪',variantName:'勇毅投枪'});
    expect(nameOf('x0')).toMatchObject({variantName:'特殊重击'});
    expect(nameOf('x1')).toMatchObject({variantName:'强化特殊重击'});
  });
});
