import { describe, expect, it } from 'vitest';
import { getCnAbyssRooms, resolveCnEnemyPreset } from '../../data/cnEnemyPresets';
import { isCnAbyssOverlimitHit, resolveCnAbyssSkillKind } from '../../simulation/mechanics/cnNativeLayerState';
import { resolveCnAbyssTriggerTargetIds } from '../../simulation/mechanics/cnNativeLayerState';
import { createCnPlanningWorkerRuntime } from '../../features/workbench/cnPlanningWorkerRuntime';
import { CN_NEW_PLANNING_CATALOG, CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { normalizeCnPlanning, createCnPlanningActionDraft, CN_PLANNING_MODE } from '../../domain/cnPlanningDraft';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';

const SOURCE='cn-pc-35102511-planning';

describe('35102511 abyss environment contract',()=>{
  it('exposes the seven static/trigger environments with native identifiers',()=>{
    const rooms=getCnAbyssRooms(SOURCE);
    const floors=[...new Map(rooms.map(room=>[room.floorId,room])).values()];
    const environments=floors.map(room=>room.environment).filter(Boolean);
    expect(environments).toHaveLength(14);
    expect(environments.filter(row=>row.runtimeCoverage==='static-property-modeled')).toHaveLength(7);
    expect(environments.filter(row=>row.runtimeCoverage==='trigger-event-modeled')).toHaveLength(7);
    expect(environments.flatMap(row=>row.triggerElementIds??[])).toEqual(expect.arrayContaining([
      17001318,17001354,17001306,17001328,17001355,17001325,17001322,
    ]));
    const breakRooms=rooms.filter(room=>room.environment?.id===1020002);
    expect(breakRooms.every(room=>room.environment.breakDamageUpBasisPoints===22000)).toBe(true);
  });

  it('keeps rotation rooms unselected by default and resolves only an explicit option',()=>{
    const room=getCnAbyssRooms(SOURCE).find(row=>row.id===35120);
    expect(room.environment).toBeNull();
    expect(room.selectableEnvironments.map(row=>row.id)).toEqual([17002100,17002200,17002300]);
    const target=room.waves[0].enemies[0];
    const base={enemyId:target.enemyId,packId:target.packId,level:room.level,abyssRoomId:room.id,spawnObjectId:room.waves[0].spawnObjectId};
    const cold=resolveCnEnemyPreset(SOURCE,base);
    expect(cold.abyss).toMatchObject({environment:null,selectedEnvironmentId:null,selectedAbyssBuffId:null});
    expect(cold.abyss.selectableEnvironments).toHaveLength(3);
    const selected=resolveCnEnemyPreset(SOURCE,{...base,selectedAbyssBuffId:17002100});
    expect(selected.abyss.selectedEnvironmentId).toBe(17002100);
    expect(selected.abyss.environment).toMatchObject({id:17002100,name:'破限'});
    expect(selected.abyss.environment.actorTriggerChains[0].triggerKind).toBe('element-overdrive');
    expect(()=>resolveCnEnemyPreset(SOURCE,{...base,selectedAbyssBuffId:17003100})).toThrow('不属于当前轮换环境组');
  });

  it('preserves the 3217420 room source and fixed-environment behavior',()=>{
    const room=getCnAbyssRooms('cn-pc-3217420-planning').find(row=>row.id===34890);
    expect(room.environment).toMatchObject({id:1020004,name:'星馈',runtimeCoverage:'trigger-event-modeled'});
    expect(room.environment.actorTriggerChains[0]).toMatchObject({elementId:17001328,followUpSkillTag:2,cooldownDurationMs:30000});
  });

  it('resolves a live all-heroes trigger to both actors while 3217420 keeps owner-only fallback', () => {
    const chain = { elementId: 17001322, sourceSnapshotId: SOURCE };
    const heroes = ['actor-101003', 'actor-101007'];
    expect(resolveCnAbyssTriggerTargetIds({ chain, abyssEnvironment: { targetPolicy: 'all-heroes' }, sourceSnapshotId: SOURCE,
      actorId: heroes[0], heroIds: heroes })).toEqual(heroes);
    expect(resolveCnAbyssTriggerTargetIds({ chain: { elementId: 17001322 }, abyssEnvironment: { targetPolicy: 'all-heroes' },
      sourceSnapshotId: 'cn-pc-3217420-planning', actorId: heroes[0], heroIds: heroes })).toEqual([heroes[0]]);
    expect(resolveCnAbyssTriggerTargetIds({ chain, abyssEnvironment: { targetPolicy: 'all-heroes' }, sourceSnapshotId: SOURCE,
      actorId: heroes[0], heroIds: [] })).toEqual([]);
  });

  it('resolves native skill kinds without UI actionKind and gates overlimit leaves',()=>{
    expect(resolveCnAbyssSkillKind({action:{skillId:10400112},skillTags:[]})).toBe('star-skill');
    expect(resolveCnAbyssSkillKind({action:{skillId:10400113},skillTags:[]})).toBe('ultimate');
    expect(resolveCnAbyssSkillKind({action:{skillId:10400101},skillTags:[]})).toBe('normal-attack');
    expect(resolveCnAbyssSkillKind({action:{skillId:10400110},skillTags:[]})).toBe('charged-attack');
    expect(resolveCnAbyssSkillKind({action:{skillId:999999},skillTags:[1]})).toBe('normal-attack');
    expect(isCnAbyssOverlimitHit({hitKey:'cn-mark:consume:1',elementId:796})).toBe(true);
    expect(isCnAbyssOverlimitHit({hitKey:'cn-mark:light-real:1',elementId:996})).toBe(false);
    expect(isCnAbyssOverlimitHit({hitKey:'ordinary-hit',elementId:796})).toBe(false);
    expect(isCnAbyssOverlimitHit({damage:{mode:'overlimit'},elementId:1})).toBe(true);
  });

  it('runs 34800 fixed-seed critical through full and edit-fast Worker paths',async()=>{
    const liveCatalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===SOURCE)??CN_NEW_PLANNING_CATALOG;
    const planning=normalizeCnPlanning({mode:CN_PLANNING_MODE,source:liveCatalog});
    const characterId=104001,starts=[1520,1780,2480,3020,3540,3920,4900,5820];
    const actionCatalog=planning.catalog??liveCatalog;
    const opening=createCnPlanningActionDraft({catalog:actionCatalog,id:'e',characterId,skillId:10400112,startMs:0});
    const taps=starts.map((startMs,index)=>createCnPlanningActionDraft({catalog:actionCatalog,id:`a${index}`,characterId,skillId:10400101,startMs,normalInputMode:'tap'}));
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,ordinaryCritical:1,ordinaryCriticalSeed:1,
      targetEnemyPreset:{enemyId:310005,packId:20000105,level:60,spawnObjectId:1500009,abyssRoomId:34800}};
    const options={planning,teamSlots:[{characterId}],actions:[opening,...taps],baseline,observationMs:30000};
    const runtime=createCnPlanningWorkerRuntime();
    const [full,fast]=await Promise.all([
      runtime({kind:'cn-planning',bossScope:true,resultMode:'full',options}),
      runtime({kind:'cn-planning',bossScope:true,resultMode:'edit-fast',options}),
    ]);
    expect(full.ok,full.error).toBe(true); expect(fast.ok,fast.error).toBe(true);
    const fullDamage=full.report.totals?.enemyHpDamage??full.report.totals?.totalDamage??full.report.damageAttribution?.totalDamage??full.report.damageAttribution?.total;
    const fastDamage=fast.report.totals?.enemyHpDamage??fast.report.totals?.totalDamage??fast.report.damageAttribution?.totalDamage??fast.report.damageAttribution?.total;
    expect(fastDamage).toBe(fullDamage);
    expect(fullDamage).toBeGreaterThan(4022);
    const bars=(fast.report.timelineOverlays?.buffBars??[]).filter(row=>row.effectId==='abyss:17001114');
    expect(bars.length).toBeGreaterThan(0);
  });
});
