// @vitest-environment jsdom
import {existsSync} from 'node:fs';
import {URL as FileURL} from 'node:url';
import {enableAutoUnmount,mount,flushPromises} from '@vue/test-utils';
import {afterEach,describe,expect,it,vi} from 'vitest';
import CnDirectLoadoutModal from '../../features/workbench/CnDirectLoadoutModal.vue';
import CnPlanningCharacterSelect from '../../features/workbench/CnPlanningCharacterSelect.vue';
import {CN_NEW_PLANNING_CATALOG,CN_PLANNING_CATALOGS} from '../../data/cnCurrentPlanningCatalog';
import {getCnPlanningPets} from '../../domain/cnPetPlanning';
import {getWorkbenchCharacterPortraitUrl,getWorkbenchLiveSoulessenceIconUrl} from '../../data/cnCharacterPortraits';
import liveLoadout from '../../data/cn35102511LoadoutCatalog.json';
import betaLoadout from '../../data/cn3217420LoadoutCatalog.json';
import liveArt from '../../data/cn35102511OfficialAssets.json';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCurrentCnPlanning,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {createCnBossReleaseDraft} from '../../domain/cnBossRelease';
import {inspectCnCharacterPlanning} from '../../domain/cnCharacterPlanning';
import {createWorkbenchDraftSnapshot,createWorkbenchProjectFileSnapshot,parseWorkbenchDraft,parseWorkbenchProjectFile}
  from '../../domain/workbenchDraftStorage';

vi.mock('../../domain/buildProfile',async original=>({...await original(),IS_CN_PUBLIC_BETA:true}));
enableAutoUnmount(afterEach);
const live='cn-pc-35102511-planning',beta='cn-pc-3217420-planning';

describe('35102511 workbench selection',()=>{
  it('starts new public plans on the live snapshot while retaining both rosters',()=>{
    const draft=createCnBossReleaseDraft({teamSlots:[{}, {}, {}]},'blank-team',CN_NEW_PLANNING_CATALOG);
    const planning=draft.cnPlanning;
    expect(planning.source.sourceSnapshotId).toBe(live);
    expect(planning.source.packageBuilds.static_package).toBe('2868078');
    expect(resolveCnPlanningSource(planning).heroes).toHaveLength(24);
    expect(getCnPlanningPets(live)).toHaveLength(217);
    expect(getCnPlanningPets(beta)).toHaveLength(216);
    expect(createCurrentCnPlanning().source.sourceSnapshotId).toBe(beta);
    expect(getCnPlanningPets(live).find(row=>row.id===500639)?.name).toBe('薄金鬼');
  });

  it('restores and imports unmarked beta plans only with a matching beta source identity',()=>{
    const betaCatalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===beta);
    const draft=createCnBossReleaseDraft({teamSlots:[{}, {}, {}]},'eq',betaCatalog);
    draft.actionDrafts=draft.actionDrafts.filter(row=>row.skillId===10101012);
    for(const [write,read] of [
      [createWorkbenchDraftSnapshot,parseWorkbenchDraft],
      [createWorkbenchProjectFileSnapshot,parseWorkbenchProjectFile],
    ]){
      const payload=write(draft);
      for(const row of [payload,...payload.scenarioWorkspace.scenarios.map(scenario=>scenario.draft)]){
        delete row.cnPlanning.source.sourceSnapshotId;
      }
      const restored=read(JSON.stringify(payload));
      expect(restored?.cnPlanning?.source?.sourceSnapshotId).toBe(beta);
      expect(resolveCnPlanningSource(restored.cnPlanning).status).toBe('ready');
      expect(restored.actionDrafts.map(row=>row.skillId)).toEqual(draft.actionDrafts.map(row=>row.skillId));
      expect(inspectCnCharacterPlanning({planning:restored.cnPlanning,actions:restored.actionDrafts,
        teamSlots:restored.teamSlots,baseline:restored.projectTransport.cnPlanningReferenceBaseline}).issues).toEqual([]);
      payload.cnPlanning.source.packageBuilds.default_package='35089360';
      expect(read(JSON.stringify(payload))).toBeNull();
    }
  });

  it('offers 源千代 in the actual picker and resolves versioned assets to files',async()=>{
    const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId===live);
    const picker=mount(CnPlanningCharacterSelect,{props:{index:0,slots:[{characterId:null}],heroes:catalog.characters,sourceSnapshotId:live}});
    expect(picker.find('option[value="hero:104001"]').text()).toBe('源千代');
    expect(getWorkbenchCharacterPortraitUrl(104001,live)).toBe('/assets/35102511/characters/tex_hero_head_big_104001.png');
    for(const asset of liveArt.assets)expect(existsSync(new FileURL(`../../../public/${asset.path}`,import.meta.url)),asset.path).toBe(true);
  });

  it('renders the new soul cards with official icons and keeps the beta catalogue separate',async()=>{
    const wrapper=mount(CnDirectLoadoutModal,{props:{visible:true,theme:'dark',mode:'soulessence',characterId:104001,
      characterName:'源千代',baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1},
      catalog:liveLoadout}});
    await flushPromises();
    const modal=document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
    expect(modal).toBeTruthy();
    for(const [id,name] of [[10086,'庭有时雨'],[10148,'不思议集市'],[10164,'斩尽妖影']]){
      const card=modal.querySelector(`[data-item-id="${id}"]`);
      expect(card?.textContent).toContain(name);
      expect(card?.querySelector('img')?.getAttribute('src')).toBe(getWorkbenchLiveSoulessenceIconUrl(id));
    }
    await wrapper.setProps({catalog:betaLoadout,characterId:101010,characterName:'涂山小玉'});
    await flushPromises();
    expect(document.body.querySelectorAll('[data-item-id="10086"], [data-item-id="10148"], [data-item-id="10164"]'))
      .toHaveLength(0);
  });
});
