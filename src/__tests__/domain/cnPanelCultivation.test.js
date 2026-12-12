import {describe,expect,it,vi} from 'vitest';
import {
  CN_PANEL_CULTIVATION_DEFAULTS,getCnPanelCultivationCatalog,normalizeCnHeroFavorabilityLevel,normalizeCnPetPotentialLevels,
  normalizeCnPetGeneSlots,normalizeCnPetFavorabilityLevel,normalizeCnPetCodex,normalizeCnHomeTotems,
  resolveCnHeroFavorabilityBonus,resolveCnHomeTotemBonuses,resolveCnPetFavorabilityEffects,
  resolveCnPetPotentialAttributes,resolveCnPetGeneEffects,resolveCnPetCodexBonus,
} from '../../domain/cnPanelCultivation';
import {collectCnPetDeployments} from '../../domain/cnPetPlanning';
import {createWorkbenchScenarioDraftSnapshot} from '../../domain/workbenchDraftStorage';

const catalog=getCnPanelCultivationCatalog();
const levelOneTotems=Object.fromEntries(Object.keys(catalog.homeTotems).map(id=>[id,1]));
const capturedTotems={5:80,52:20,53:20,54:20,55:20,56:20,57:20,58:20,59:20,60:20};
const genes=(...ids)=>ids.map((geneId,index)=>({slot:index+1,geneId,geneLevel:0}));
const atkHp=(atk,hp)=>atk?{2001:atk,2005:hp}:{};
const petReturn6={2001:60,2003:12,2005:240,2229:30};
const petReturn1={2001:10,2003:2,2005:40,2229:5};
const petReturn8={2001:80,2003:16,2005:320,2229:40};
const petReturn2={2001:20,2003:4,2005:80,2229:10};
// SCAbyssHeroInfoSync and the first SCHeroAttrInfoSync in each report.
// Potential entries are [level,value] in ATK, HP, DEF, CRI, break, overlimit order.
const logActors={
  maple:[199008,7,atkHp(12,110),500755,6,petReturn6,[[7,140],[5,120],[5,120],[7,1200],[5,120],[5,120]],
    genes(536005,533005,533080,533053,533034,533056,533021,533084),{7:180,8:3500,59:2000,1001:2660,1003:500,1005:150}],
  traveler:[199001,0,{},500370,1,petReturn1,[[3,100],[6,130],[4,110],[4,200],[4,110],[7,140]],
    genes(532074,533025),{22:420}],
  xiaoyu:[101010,4,atkHp(6,55),500185,1,petReturn1,[[4,110],[4,110],[3,100],[5,400],[8,150],[4,110]],
    genes(536026,533076,533064),{7:300,8:830,29:1700,1005:230}],
  anis:[112002,5,atkHp(12,55),500399,6,petReturn6,[[5,120],[7,140],[5,120],[5,400],[5,120],[5,120]],
    genes(532091,533041,533064,532092,533088,533062,533065,533095),{8:1200,105:400,1005:850,2005:750}],
  pepe:[101008,0,{},500537,8,petReturn8,[[4,110],[4,110],[5,120],[7,1200],[3,100],[7,140]],
    genes(536012,533073,533066,533078,533062,533075,533065,533036),{7:600,8:1660,23:3000,1001:1430,1005:790,2005:750}],
  sharr:[109002,7,atkHp(12,110),500933,2,petReturn2,[[4,110],[4,110],[5,120],[3,100],[8,150],[4,110]],
    genes(532058,533019,533064,533100),{59:1000,231:250,1001:360,1005:230}],
};
const mapleAgain=[...logActors.maple];
mapleAgain[7]=genes(536005,533005,533080,533083,533081,533056,533021,533084);
mapleAgain[8]={8:5070,59:2000,1001:2910,1003:880,1005:150};
const xiaoyuAgain=[...logActors.xiaoyu];
xiaoyuAgain[1]=5;xiaoyuAgain[2]=atkHp(12,55);
const roomActors=[
  [34870,[logActors.maple,logActors.traveler,logActors.xiaoyu]],
  [34880,[logActors.anis,logActors.pepe,logActors.sharr]],
  [34890,[mapleAgain,logActors.traveler,xiaoyuAgain]],
  [34900,[logActors.anis,logActors.pepe,logActors.sharr]],
];

describe('3217420 panel cultivation',()=>{
  it('projects the current roster and compact source rows',()=>{
    expect(catalog).toMatchObject({kind:'cn-panel-cultivation-catalog',sourceSnapshotId:'cn-pc-3217420',schemaVersion:1});
    expect(Object.keys(catalog.heroFavorability)).toHaveLength(23);
    expect(Object.keys(catalog.petPotential.speciesTemplates)).toHaveLength(216);
    expect(Object.keys(catalog.petPotential.growthTemplates)).toHaveLength(100);
    expect(catalog.petPotential.hobbies).toHaveLength(9);
    expect(catalog.petGenes.entries).toHaveLength(234);
    expect(catalog.petGenes.entries.filter(gene=>Object.keys(gene.attributes).length)).toHaveLength(122);
    expect(Object.keys(catalog.petCodex.rewardsBySpeciesId)).toHaveLength(216);
    expect(Object.keys(catalog.homeTotems)).toHaveLength(10);
    expect(Object.keys(catalog.diagnostics.duplicateCodexLevels)).toEqual(['500764','500765','500766']);
    expect(catalog.attributeLabels[229].name).toBe('超限强度');
  });

  it('provides clean simplified Chinese L1 descriptions for all genes and resolved selections',()=>{
    const descriptions=new Map(catalog.petGenes.entries.map(row=>[row.id,row.description]));
    expect(descriptions.size).toBe(234);
    for(const [id,text] of descriptions){
      expect(text,`gene ${id}`).toMatch(/\p{Script=Han}/u);
      expect(text,`gene ${id}`).not.toMatch(/[\uFFFD{}<>]|%(?:\d+\$)?[sdif]|&(?:#[x\da-f]+|[a-z]+);/iu);
    }
    expect(descriptions.get(533001)).toBe('自身暴击率提高6.7%。');
    // The three detail texts have different numeric values from the L1 table.
    expect(descriptions.get(533803)).toContain('生命值上限4%');
    expect(descriptions.get(533817)).toContain('伤害提高15%');
    expect(descriptions.get(533824)).toContain('暴击伤害提高30%');
    const geneSlots=genes(533001,532091);
    const {slots,pendingSkillGenes}=resolveCnPetGeneEffects({geneSlots});
    expect(slots).toEqual(geneSlots.map(slot=>({...slot,description:descriptions.get(slot.geneId)})));
    expect(pendingSkillGenes).toMatchObject([{geneId:532091,description:descriptions.get(532091)}]);
    expect(normalizeCnPetGeneSlots(slots)).toEqual(geneSlots);
  });

  it.each(roomActors)('matches the three opening panel configurations of room %i',(_room,actors)=>{
    for(const [characterId,heroLevel,heroAttrs,petId,level,returnAttrs,tiers,geneSlots,geneAttrs] of actors){
      expect(resolveCnHeroFavorabilityBonus({characterId,level:heroLevel}).attributes).toEqual(heroAttrs);
      expect(resolveCnPetFavorabilityEffects({petId,level}).heroReturnAttributes).toEqual(returnAttrs);
      expect(resolveCnHomeTotemBonuses({levelsByBuildId:levelOneTotems}).attributes).toEqual(capturedTotems);
      expect(resolveCnPetGeneEffects({geneSlots})).toMatchObject({slots:geneSlots,staticAttributes:geneAttrs});
      for(const {geneId} of geneSlots)
        expect(catalog.petGenes.entries.find(gene=>gene.id===geneId)).toMatchObject({skillId:geneId,skillLevel:1});
      const ids=[1,5,3,7,230,229];
      const levels=Object.fromEntries(tiers.map(([tier],index)=>[ids[index],tier]));
      const potential=resolveCnPetPotentialAttributes({petId,petLevel:33,potentialLevelsByAttrId:levels});
      expect(potential.active).toBe(true);
      for(const [index,[tier,value]] of tiers.entries())
        expect(potential.dimensions.find(row=>row.attrId===ids[index])).toMatchObject({level:tier,value});
    }
  });

  it('normalizes legacy unset values, stale IDs and competing slots',()=>{
    expect(CN_PANEL_CULTIVATION_DEFAULTS.baseline.heroFavorabilityLevel).toBe(0);
    expect(normalizeCnHeroFavorabilityLevel(101010,'10')).toBe(10);
    expect(normalizeCnHeroFavorabilityLevel(199001,1)).toBe(0);
    expect(normalizeCnHeroFavorabilityLevel(101010,1.5)).toBe(0);
    expect(normalizeCnPetFavorabilityLevel(0)).toBeNull();
    expect(normalizeCnPetFavorabilityLevel('10')).toBe(10);
    expect(normalizeCnPetPotentialLevels({1:'9',2:9,5:0,229:8,230:10})).toEqual({1:9,229:8});
    expect(normalizeCnHomeTotems({levelsByBuildId:{140001:'15',140002:16,140010:0,140011:2}}))
      .toEqual({levelsByBuildId:{140001:15,140010:0}});
    const geneSlots=[...genes(533041,532091,533036,533041),{slot:1,geneId:533025,geneLevel:0},
      {slot:9,geneId:533025,geneLevel:0},{slot:5,geneId:533025,geneLevel:1}];
    expect(normalizeCnPetGeneSlots(geneSlots)).toEqual(genes(533041,532091,533036));
    const effects=resolveCnPetGeneEffects({geneSlots});
    expect(effects).toMatchObject({activeSkillIds:[533041,532091],supportedSkillIds:[533041],
      pendingSkillGenes:[{geneId:532091,status:'fixed-boss-inactive',reason:'固定木桩无来袭，缺少低于 50% 生命事件'}],staticAttributes:{1001:1430}});
    expect(effects.issues.map(issue=>issue.code)).toEqual(['duplicate-gene-id','duplicate-gene-slot','invalid-gene-slot','invalid-gene-slot']);
  });

  it('resolves each provider in native units and preserves the candidate boundary',()=>{
    const favor=resolveCnPetFavorabilityEffects({petId:500537,level:10,
      heroUpstreamAttributes:{1:1000.5,1001:1000,2001:100,3:222,2003:10,5:10000,2005:200,52:300}});
    expect(favor).toMatchObject({petInheritRatioBps:1800,petInheritAttributes:{2001:432,2003:82,2005:3672}});
    expect(resolveCnPetFavorabilityEffects({petId:500537,level:null}).heroReturnAttributes).toEqual({});
    const base=resolveCnPetPotentialAttributes({petId:500537,petLevel:72});
    expect(base.active).toBe(false);
    expect(Object.values(base.deltaVsDefault)).toEqual([0,0,0,0,0,0]);
    const cultivated=resolveCnPetPotentialAttributes({petId:500537,petLevel:72,potentialLevelsByAttrId:{1:4,7:7}});
    expect(cultivated.baseAttributesByAttrId[7]).toBe(2654);
    expect(cultivated.dimensions.find(row=>row.attrId===5)).toMatchObject({level:null,value:null});
    expect(resolveCnHomeTotemBonuses({levelsByBuildId:{140001:15,140010:15}})).toMatchObject({
      attributes:{5:500,52:300},totalActiveCount:2,
    });
    const all=[1337,1344,1338,1339,1340];
    expect(resolveCnPetCodexBonus({petId:500537,cnPetCodex:{mode:'manual',claimedRewardIdsBySpeciesId:{500537:all}}}))
      .toMatchObject({attributes:{2001:16,2003:8,2005:200},claimedRewardIds:all});
    const duplicate=catalog.petCodex.rewardsBySpeciesId[500764].filter(row=>row.level===4).map(row=>row.rewardId);
    expect(duplicate).toHaveLength(2);
    const raw={mode:'manual',claimedRewardIdsBySpeciesId:{500764:duplicate,500537:[duplicate[0]]}};
    expect(normalizeCnPetCodex(raw)).toEqual({mode:'manual',claimedRewardIdsBySpeciesId:{500764:[duplicate[0]]}});
    expect(resolveCnPetCodexBonus({petId:500764,cnPetCodex:{...raw,mode:'unset'}})).toMatchObject({
      claimedRewardIds:[],attributes:{},hasDuplicateSourceRows:true,
    });
  });

  it('matches native template rounding for explicit potential on real pets',()=>{
    const cultivated=resolveCnPetPotentialAttributes({petId:500004,petLevel:79,potentialLevelsByAttrId:{5:1,7:7}});
    expect(cultivated.active).toBe(true);
    // GetPetConfigAtt: float32(11283 * 7462 / 10000) = 8419.375.
    // PetBaseAttrProvider: float32(8419.375 * 0.8) = 6735.5, which displays as 6736.
    expect(cultivated.baseAttributesByAttrId).toEqual({
      1:234.61380004882812,3:234.89599609375,5:6735.5,7:2376,229:146.92660522460938,230:160,
    });
    expect(cultivated.dimensions.find(row=>row.attrId===7)).toMatchObject({isRatio:true,level:7,value:1200});

    const second=resolveCnPetPotentialAttributes({petId:500026,petLevel:93,potentialLevelsByAttrId:{5:7}});
    // 6467 * 8513 / 10000, then tier 7 at 140%, stays below the midpoint.
    expect(second.baseAttributesByAttrId[5]).toBe(7707.49951171875);
  });

  it('keeps the legacy level-one template for unset potential values',()=>{
    for(const potentialLevelsByAttrId of [undefined,null,0,{}, {5:0}]){
      const potential=resolveCnPetPotentialAttributes({petId:500004,petLevel:79,potentialLevelsByAttrId});
      expect(potential.active).toBe(false);
      expect(potential.baseAttributesByAttrId).toEqual({
        1:11.333999633789062,3:49.915401458740234,5:1813.177978515625,7:1176,229:19.795499801635742,230:160,
      });
      expect(Object.values(potential.deltaVsDefault)).toEqual([0,0,0,0,0,0]);
    }
  });

  it('round trips supported fields and collects clean per-owner deployments',()=>{
    const snapshot=createWorkbenchScenarioDraftSnapshot({projectTransport:{
      cnPlanningBaselinesByCharacter:{101010:{nativePanel:1,heroFavorabilityLevel:'5'},199001:{heroFavorabilityLevel:2}},
      cnPlanningPetByCharacter:{101010:{petId:500537,petLevel:72,initialSp:100,potentialLevelsByAttrId:{1:9,8:2},
        geneSlots:genes(533041,533041),petFavorabilityLevel:'8'},199001:{petId:500370,petLevel:1,initialSp:0}},
      cnHomeTotems:{levelsByBuildId:{140010:10,140020:9}},
      cnPetCodex:{mode:'manual',claimedRewardIdsBySpeciesId:{500537:[1337,1337,1]}},
    }});
    expect(snapshot.projectTransport).toMatchObject({
      cnPlanningBaselinesByCharacter:{101010:{nativePanel:1,heroFavorabilityLevel:5},199001:{heroFavorabilityLevel:0}},
      cnHomeTotems:{levelsByBuildId:{140010:10}},cnPetCodex:{mode:'manual',claimedRewardIdsBySpeciesId:{500537:[1337]}},
    });
    const byCharacter=snapshot.projectTransport.cnPlanningPetByCharacter;
    expect(byCharacter[199001]).toMatchObject(CN_PANEL_CULTIVATION_DEFAULTS.petSelection);
    expect(collectCnPetDeployments([{characterId:101010},{characterId:112002}],byCharacter)).toEqual([{
      ownerActorId:'actor-101010',petId:500537,petLevel:72,initialSp:100,petFavorabilityLevel:8,
      potentialLevelsByAttrId:{1:9},geneSlots:genes(533041),
    }]);
  });

  it('recalculates real Boss inputs through the Worker and keeps captured panels locked',async()=>{
    vi.stubEnv('MODE','cn-boss-public-beta');
    vi.resetModules();
    try{
      const [
        {createCurrentCnPlanning,createCnPlanningActionDraft,resolveCnPlanningSource},
        {CN_PLANNING_REFERENCE_BASELINE},
        {createCnCharacterPlanningInput},
        {createCnTeamPlanningInput},
        {loadCnCharacterRuntimeSource},
        {createCnPlanningWorkerRuntime},
        {compileCnProject},
      ]=await Promise.all([
        import('../../domain/cnPlanningDraft'),import('../../domain/cnPlanningCalculation'),
        import('../../domain/cnCharacterPlanning'),import('../../domain/cnTeamPlanning'),import('../../data/cnCharacterRuntimeSource'),
        import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../simulation/compiler/compileCnProject'),
      ]);
      const planning=createCurrentCnPlanning(),current=resolveCnPlanningSource(planning).catalog;
      const characterId=101010,ownerActorId='actor-101010',petId=500537;
      const source=await loadCnCharacterRuntimeSource(characterId,current.sourceSnapshotId);
      const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100};
      const options={
        planning,teamSlots:[{characterId}],baseline,observationMs:6000,
        actions:[createCnPlanningActionDraft({catalog:current,id:'hero-skill',characterId,skillId:10101012,startMs:0})],
        petDeployments:[{ownerActorId,petId,petLevel:72,signatureLevel:1,initialSp:100}],
        petCommands:[{id:'pet-command',ownerActorId,timeMs:3000}],
      };
      const prepare=value=>{
        const input=createCnCharacterPlanningInput(value,source);
        expect(input.project.metadata.secondPassive).toBe('uniformly-unwired');
        return compileCnProject(input.project,input.gameData).actors[0].cnCultivationAttributes;
      };
      const worker=createCnPlanningWorkerRuntime();
      const run=async value=>{
        const result=await worker({kind:'cn-planning',options:value,bossScope:true,resultMode:'full'});
        expect(result.ok,result.error).toBe(true);
        return result.report;
      };
      const basePanel=prepare(options);
      const baseReport=await run(options);
      const legacy=await run({...options,baseline:{...baseline,heroFavorabilityLevel:0},petDeployments:[
        {...options.petDeployments[0],...CN_PANEL_CULTIVATION_DEFAULTS.petSelection},
      ]});
      expect(legacy.deltas).toEqual(baseReport.deltas);
      const hp=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage').reduce((total,row)=>total+row.delta,0);
      expect(hp(baseReport)).toBeGreaterThan(0);
      const hero=await run({...options,baseline:{...baseline,heroFavorabilityLevel:10}});
      const totem=await run({...options,projectTransport:{cnHomeTotems:{levelsByBuildId:Object.fromEntries(
        Object.keys(catalog.homeTotems).map(id=>[id,15]))}}});
      expect(hp(hero)).toBeGreaterThan(hp(baseReport));
      expect(hp(totem)).toBeGreaterThan(hp(baseReport));
      const petSelection=fields=>({...options,petDeployments:[{...options.petDeployments[0],...fields}]});
      const favored=petSelection({petFavorabilityLevel:10});
      const favorablePanel=prepare(favored);
      const attack=panel=>panel.attributes.find(row=>row.id===1).effectiveValue;
      expect(attack(favorablePanel)-attack(basePanel)).toBeCloseTo(100,4);
      const favorReport=await run(favored);
      expect(hp(favorReport)).toBeGreaterThan(hp(baseReport));
      expect(favorReport.nativePets.instances[0].panelCultivation.petInheritAttributes).toEqual(
        resolveCnPetFavorabilityEffects({petId,level:10,heroUpstreamAttributes:favorablePanel.heroUpstreamAttributes}).petInheritAttributes);
      expect(favorablePanel.heroUpstreamAttributes[2001]??0).toBe(basePanel.attributes.find(row=>row.id===1).extraValue);
      expect(attack(prepare(petSelection({petId:500399})))).toBe(attack(basePanel));
      expect(attack(prepare({...options,petCommands:[],petDeployments:[]}))).toBe(attack(basePanel));
      const secondSource=await loadCnCharacterRuntimeSource(101008,current.sourceSnapshotId);
      const team={...favored,teamSlots:[{characterId},{characterId:101008}],cnHomeTotems:{levelsByBuildId:levelOneTotems}};
      const teamInput=createCnTeamPlanningInput(team,[source,secondSource]);
      const party=compileCnProject(teamInput.project,teamInput.gameData).actors;
      expect(party.map(actor=>actor.cnCultivationAttributes.components
        .find(component=>component.kind==='native-home-totems').attributes.find(row=>row.id===52).value)).toEqual([20,20]);
      expect(party.map(actor=>actor.cnCultivationAttributes.components
        .some(component=>component.kind==='native-pet-favorability-return'))).toEqual([true,false]);

      const potential=await run(petSelection({potentialLevelsByAttrId:{1:9}}));
      const gene=await run(petSelection({geneSlots:genes(533036,533041,532091,533041)}));
      const codex=await run({...options,cnPetCodex:{mode:'manual',claimedRewardIdsBySpeciesId:{500537:[1337,1344,1338,1339,1340]}}});
      const petAttack=report=>report.nativePets.instances[0].attack;
      expect(petAttack(potential)).toBeCloseTo(resolveCnPetPotentialAttributes({
        petId,petLevel:72,potentialLevelsByAttrId:{1:9},
      }).baseAttributesByAttrId[1],3);
      expect(petAttack(gene)).toBeCloseTo(petAttack(baseReport)*1.143,3);
      expect(petAttack(codex)-petAttack(baseReport)).toBeCloseTo(16,3);
      const petHp=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetInstanceId)
        .reduce((total,row)=>total+row.delta,0);
      expect(petHp(baseReport)).toBeGreaterThan(0);
      for(const changed of [potential,gene,codex]){
        expect(petHp(changed)).toBeGreaterThan(petHp(baseReport));
        expect(hp(changed)-petHp(changed)).toBe(hp(baseReport)-petHp(baseReport));
      }
      expect(gene.nativePets.instances[0].capturedModuleSkills).toEqual([
        expect.objectContaining({skillId:533041,status:'modeled',rootElementId:533041001}),
        expect.objectContaining({skillId:532091,status:'fixed-boss-inactive',listenerRegistered:true}),
      ]);
      expect(gene.nativePets.instances[0].panelCultivation.diagnostics).toMatchObject([{geneId:532091,status:'fixed-boss-inactive',reason:'固定木桩无来袭，缺少低于 50% 生命事件'}]);
      expect(gene.effects.petModifiers.flatMap(effect=>effect.modifiers)).toContainEqual(
        expect.objectContaining({attributeId:115,valueRaw:-1260}));

      const capturedOpeningPanel={kind:'captured-opening-panel',source:basePanel.source,
        attributes:basePanel.attributes,elementPropertyIds:basePanel.elementPropertyIds};
      const locked={...options,baseline:{...baseline,capturedOpeningPanel}};
      const lockedReport=await run(locked);
      const editedLocked=await run({...locked,baseline:{...locked.baseline,heroFavorabilityLevel:10},
        cnHomeTotems:{levelsByBuildId:levelOneTotems},cnPetCodex:{mode:'manual',claimedRewardIdsBySpeciesId:{500537:[1337]}},
        petDeployments:[{...options.petDeployments[0],petFavorabilityLevel:10,potentialLevelsByAttrId:{1:9},geneSlots:genes(533036,533041)}],
      });
      expect(editedLocked.deltas).toEqual(lockedReport.deltas);
      expect(editedLocked.nativePets.instances).toEqual(lockedReport.nativePets.instances);
    }finally{
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  },30000);
});
