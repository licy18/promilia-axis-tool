import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {CN_CURRENT_PLANNING_CATALOG,CN_PLANNING_CATALOGS} from '../../data/cnCurrentPlanningCatalog';
import {loadCnCharacterRuntimeSource} from '../../data/cnCharacterRuntimeSource';
import {getCnJointStrikeTargetSource,getCnPlanningSourceProfile,loadCnPlanningSourceLoadout,loadCnPlanningSourcePet,
  projectCnPlanningSourceData} from '../../data/cnPlanningSourceData';
import {CN_LIVE_35102511_SOURCE_ID as live,CN_PUBLIC_BETA_SOURCE_ID as beta,
  isCnLive35102511Snapshot,isCnRuntimeIdentity,resolveCnSourceSnapshot} from '../../simulation/compiler/cnSourceSnapshot';

const dataPath = new URL('../../data/',import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path,dataPath),'utf8'));
const liveData = name => read(`cn35102511${name}.json`);
const bundle = (id,snapshot=live) => read(`generated/cn-character-sources/${snapshot}/cnCharacterSource_${id}.json`);
const pet = (id,snapshot=live) => read(`generated/cn-pet-sources/${snapshot}/pet-source-${id}.json`);
const sourceFiles = (owner,snapshot) => readdirSync(new URL(`generated/cn-${owner}-sources/${snapshot}/`,dataPath))
  .filter(file=>owner==='pet'?/^pet-source-\d+\.json$/.test(file):/^cnCharacterSource_\d+\.json$/.test(file));
const newest = CN_PLANNING_CATALOGS.find(catalog=>catalog.sourceSnapshotId===live);
const older = CN_PLANNING_CATALOGS.find(catalog=>catalog.sourceSnapshotId===beta);

describe('independent 35102511 client snapshot',()=>{
  it('keeps both source identities and the existing default plan',()=>{
    expect(CN_CURRENT_PLANNING_CATALOG.sourceSnapshotId).not.toBe(live);
    expect(newest.characters).toHaveLength(24);
    expect(older.characters).toHaveLength(23);
    expect(sourceFiles('character',live)).toHaveLength(24);
    expect(sourceFiles('character',beta)).toHaveLength(23);
    const profile=getCnPlanningSourceProfile(live);
    expect(profile).toMatchObject({dataBuild:'35102511',mechanicsBuild:'35102511',
      packageBuilds:{raw_base_package:'35102511',raw_streaming_package:'35102511',raw_nostreaming_package:'35102511',
        default_package:'35089360',static_package:'2868078'}});
    expect(profile.contentReuse).toBeUndefined();
    const sourceSnapshot={...profile,characterIds:[104001]};
    const gameData={build:'35102511',rulesetId:profile.rulesetId,sourceSnapshot,
      heroBundles:[{build:'35102511',rulesetId:profile.rulesetId,sourceSnapshotId:live,hero:{id:104001}}]};
    expect(isCnRuntimeIdentity(gameData)).toBe(true);
    expect(isCnLive35102511Snapshot(gameData)).toBe(true);
    expect(resolveCnSourceSnapshot(gameData)).toEqual(sourceSnapshot);
    expect(()=>resolveCnSourceSnapshot({...gameData,heroBundles:[{sourceSnapshotId:beta,hero:{id:104001}}]})).toThrow();
    expect(()=>resolveCnSourceSnapshot({...gameData,heroBundles:[{...gameData.heroBundles[0],build:'3217420'}]})).toThrow();
    expect(()=>resolveCnSourceSnapshot({...gameData,heroBundles:[]})).toThrow();
    for (const key of Object.keys(profile.packageBuilds)) {
      const foreign={...sourceSnapshot,packageBuilds:{...profile.packageBuilds,[key]:'3217420'}};
      expect(()=>resolveCnSourceSnapshot({...gameData,sourceSnapshot:foreign})).toThrow();
    }
    expect(()=>projectCnPlanningSourceData({sourceSnapshotId:beta},live)).toThrow();
    expect(()=>projectCnPlanningSourceData({sourceSnapshotId:live},beta)).toThrow();
  });

  it('binds every playable hero to newly compiled sources and leaves P2 unwired',()=>{
    const byId=new Map(newest.characters.map(row=>[row.characterId,row]));
    expect(byId.get(104001)).toMatchObject({name:'源千代',elementId:9,secondPassive:{policy:'uniformly-unwired',skillId:10400162}});
    for (const id of byId.keys()){
      const source=bundle(id);
      expect(source.bundle).toMatchObject({build:'35102511',sourceSnapshotId:live,hero:{id},
        secondPassive:{policy:'uniformly-unwired'}});
      expect(source.programs.programs.some(row=>row.controlId===source.bundle.secondPassive.skillId&&row.runtimeReady)).toBe(false);
      expect(source.formulas.every(row=>row.build==='35102511')).toBe(true);
    }
  });

  it('loads a compiled changed hero and a same-ID frozen hero separately',async()=>{
    const [now,then]=await Promise.all([loadCnCharacterRuntimeSource(109002,live),loadCnCharacterRuntimeSource(109002,beta)]);
    expect(now.sourceSnapshotId).toBe(live);
    expect(then.sourceSnapshotId).toBe(beta);
    expect(now).not.toBe(then);
    const leaves=payload=>payload.sourceTables.skillsub_ele_value.filter(row=>row.skillId===10900213);
    expect(leaves(now)).toEqual(leaves(then));
    expect(leaves(now).filter(row=>row.level===10).map(row=>row.valueParam))
      .toEqual(['1#19000|7#10000','1#26600|7#10000','1#57000|7#10000']);
    const text=payload=>payload.sourceTables.skill_level.find(row=>row.id==='10900213_10')?.value;
    expect(text(now)).toBe('2926%|1248%');
    expect(text(then)).toBe('2744%|1222%');
    await expect(loadCnCharacterRuntimeSource(104001,beta)).rejects.toThrow();
  });

  it('rebuilds changed action sources and binds present summon graph levels',()=>{
    const changed=[101010,101014,103002,107002,107003,109002,111001,112001,109001,108002];
    for(const id of changed){
      const current=bundle(id), frozen=bundle(id,beta);
      expect(current.sourceSnapshotId).toBe(live);
      expect(current.programs.programs.length).toBeGreaterThan(0);
      expect(current.objects.some((obj,i)=>obj.source.pointer!==frozen.objects[i]?.source.pointer)).toBe(true);
    }
    for(const [id,skill] of [[101014,48014108],[108002,48006101]]){
      const source=bundle(id);
      expect(source.summonSource).toMatchObject({sourceSnapshotId:live,build:'35102511',graphSource:{packageBuild:'35089360'}});
      expect(source.sourceTables.skill.some(row=>row.id===skill)).toBe(true);
      expect(source.summonSource.elementParameterOverrides.some(row=>row.skillId===skill)).toBe(true);
    }
    const program=(id,controlId,formIndex=0)=>bundle(id).programs.programs.find(row=>
      row.controlId===controlId&&row.formIndex===formIndex).instructions;
    const touches=(instructions,elementId,frame)=>instructions.some(instruction=>
      instruction.startFrame===frame&&JSON.stringify(instruction).includes(`ast_${elementId}.asset`));
    expect(touches(program(101010,10101013),101010129,271)).toBe(true);
    expect(touches(program(107002,10700210,1),107002256,32)).toBe(true);
    expect(touches(program(109002,10900212),109002181,70)).toBe(true);
    expect(touches(program(111001,11100161),111001611,0)).toBe(true);
    expect(program(112001,11200121)).toEqual(expect.arrayContaining([
      expect.objectContaining({behaviorType:'ConfigCullEntityTimeScaleData',startFrame:0,endFrame:9}),
    ]));
    expect(bundle(112001).bundle.hero.enterSkillOffset).toBe(2);
    expect(bundle(109001).sourceTables.skillsub_logic.find(row=>row.skillId===10900143).skillTag).toBe('3');
    expect(bundle(101014).summonSource.skillDefinitions.find(row=>row.id===48014108).parentSkill).toBe(10101413);
    expect(bundle(108002).summonSource.skillDefinitions.find(row=>row.id===48006101).parentSkill).toBe(10800212);
  });

  it('preserves all historical pets and the audited new skill values',async()=>{
    expect(sourceFiles('pet',live)).toEqual([...sourceFiles('pet',beta),'pet-source-500639.json'].sort());
    expect(pet(500640).sourceSnapshotId).toBe(live);
    expect(pet(500639)).toMatchObject({sourceSnapshotId:live,dataBuild:'35102511',pet:{id:500639,name:'薄金鬼'},
      slots:{205:{skillId:50063903},206:{skillId:50063901},601:{skillId:50063904}}});
    await expect(loadCnPlanningSourcePet(live,500639)).resolves.toMatchObject({sourceSnapshotId:live,pet:{id:500639}});
    await expect(loadCnPlanningSourcePet(beta,500639)).rejects.toThrow();
    await expect(loadCnPlanningSourcePet(beta,500640)).resolves.toMatchObject({sourceSnapshotId:beta,pet:{id:500640}});
    const override=(id,rowId)=>pet(id).sourceTables.skillsub_ele_value.find(row=>row.id===rowId);
    expect(override(500370,105425).valueParam).toBe('1#10000|2#0|7#10000');
    expect(override(500313,102028).valueParam).toBe('1#900|2#0|3#0|7#10000');
    const elementMap=liveData('ObservedElements').elements;
    for(const key of [500557008,500558019]){
      expect(elementMap[key].data.fields).toMatchObject({calculateType:{rawValue:1},formulaParams:{fields:{function_2:2064}}});
    }
    const genes=read('generated/cn35102511PetGeneSkills.json');
    expect(genes.controls[533810].objectKeys.map(key=>genes.elementsByKey[key].data.fields.slot)
      .filter(slot=>slot!=null)).toEqual([1,2]);
    expect(read('generated/cn35102511PetContactCapsules.json').unitCapsules[220325].radius).toBeCloseTo(0.8);
    const anchors=read('generated/cn35102511PetFixedAreaAnchors.json');
    expect(Object.keys(anchors.anchorsByPet)).toHaveLength(20);
    expect(anchors.unboundPetIds).toEqual([]);
  });

  it('compiles all 15 new soul grades with three distinct 10164 trigger paths',async()=>{
    const list=await loadCnPlanningSourceLoadout(live);
    const old=await loadCnPlanningSourceLoadout(beta);
    expect(list.tables.soulessence).toHaveLength(80);
    expect(old.tables.soulessence).toHaveLength(77);
    expect(list.effects.skillTagsByControlId[10400113]).toEqual([4]);
    expect(Object.values(list.effects.skillTagsByControlId)).toEqual(expect.arrayContaining([[],[2,23]]));
    const expected=new Map([[10086,'庭有时雨'],[10148,'不思议集市'],[10164,'斩尽妖影']]);
    const grades=list.tables.soulessence_grade.filter(row=>expected.has(row.soulessenceId));
    expect(grades).toHaveLength(15);
    for(const [id,name] of expected){
      expect(list.tables.soulessence.find(row=>row.id===id).displayName).toBe(name);
    }
    for (const grade of grades){
      const bound=list.effects.gradeSkills.find(row=>row.skillId===grade.skillId&&row.level===grade.skillLv);
      expect(bound.supported).toBe(true);
      if(grade.soulessenceId!==10164)continue;
      expect(bound.rules).toHaveLength(3);
      expect(new Set(bound.rules.map(rule=>rule.source.assetPath)).size).toBe(3);
      for(const rule of bound.rules){
        expect(rule).toMatchObject({eventType:1,cooldownMs:3000});
        const layer=rule.conditions.find(row=>row.conditionParam1===10000);
        expect(layer.formulaParameters.slice(8,10)).toEqual([2,450]);
        expect(layer.nativeOwnerQueries[9].elementId).toBe(450);
        expect(rule.effects[0]).toMatchObject({kind:'native-layer-control',effects:[
          {durationMs:12000,maxStacks:4,modifiers:[{attributeId:7,scaleWithStacks:true}]},
          {durationMs:12000,maxStacks:4,modifiers:[{attributeId:8,scaleWithStacks:true}]}]});
      }
    }
  });

  it('uses only versioned abyss rooms and includes official art with source digests',()=>{
    const room=liveData('AbyssRooms').floors.flatMap(floor=>floor.rooms).find(item=>item.id===35400);
    expect(room).toMatchObject({level:100,waves:[{attributeMultipliers:{5:56000},enemies:[{enemyId:400121}]}]});
    expect(liveData('EnemyCatalog').enemies.find(row=>row.id===400121).name).toBe('森彩灵蝶');
    expect(getCnJointStrikeTargetSource(live).dataBuild).toBe('35102511');
    expect(getCnJointStrikeTargetSource(beta).sourceSnapshotId).toBe(beta);
    expect(liveData('FixedBossBulletBody')).toMatchObject({dataBuild:'35102511',enemyId:311004,
      hitPoint:{name:'HitPoint',localPosition:{y:1.8731025204966318}}});
    const images=liveData('OfficialAssets').assets;
    expect(images).toHaveLength(15);
    for(const asset of images){
      const bytes=readFileSync(new URL(`../../../public/${asset.path}`,import.meta.url));
      expect(bytes.subarray(1,4).toString()).toBe('PNG');
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
    }
  });
});
