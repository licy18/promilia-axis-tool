import cachedCatalog from './cn2302423PlanningCatalog.json';
import publicBetaCatalog from './cn3217420PlanningCatalog.json';
import liveCatalog from './cn35102511PlanningCatalog.json';
import {createCnSourcePlanningCatalogs,CN_CURRENT_SOURCE_SNAPSHOT_ID,CN_NEW_PLANNING_SOURCE_SNAPSHOT_ID} from './cnPlanningSourceData';
import {withCnPetActions} from '../domain/cnPetPlanning';

// Preserved P0-A projection for explicitly versioned historical saves.
// This is a semantic *editing* catalog, not a timing, damage or completeness catalog.
// Do not import the large intake fixture into the production entry.
export const CN_2243147_PLANNING_CATALOG = Object.freeze({
  sourceSnapshotId: 'cn-pc-2243147-xiaoyu',
  fixturePath: 'fixtures/client-intake/cn-xiaoyu-current-source-2243147.json',
  fixtureScope: 'not executable hero completeness',
  sourceScope: 'current tables plus byte-identical MMap mechanics; Unity media parity not established',
  rulesetId: 'cn-pc-0.3.0.6',
  dataBuild: '2243147',
  mechanicsBuild: '2160028',
  packageBuilds: Object.freeze({
    raw_base_package: '2243147',
    raw_streaming_package: '2243147',
    raw_nostreaming_package: '2243147',
    default_package: '2230156',
  }),
  characters: Object.freeze([Object.freeze({
    ownerKey: 'hero:101010',
    characterId: 101010,
    name: '涂山小玉',
    actions: Object.freeze([Object.freeze({
      skillId: 10101012,
      controlId: 10101012,
      name: '落花影',
      origin: Object.freeze({ kind: 'hero-entry', scope: 'input-candidate', field: 'skillList', tokenIndex: 1 }),
      evidence: 'heroBundle.skills[skillId=10101012].origins[0] / levels[0].text.skillName.text',
      planningDurationFrames: 30, // UI-only editable placement width, NOT client occupancy.
    })]),
  })]),
});

const sourceCatalogs=createCnSourcePlanningCatalogs(cachedCatalog,[publicBetaCatalog,liveCatalog]).map(catalog=>Object.freeze({...catalog,
  characters:Object.freeze(catalog.characters.map(hero=>withCnPetActions(hero,catalog.sourceSnapshotId)))}));
export const CN_2302423_PLANNING_CATALOG=sourceCatalogs.find(c=>c.sourceSnapshotId==='cn-pc-2302423-planning');
export const CN_2451868_PLANNING_CATALOG=sourceCatalogs.find(c=>c.sourceSnapshotId==='cn-pc-2451868-planning');
export const CN_CURRENT_PLANNING_CATALOG=sourceCatalogs.find(c=>c.sourceSnapshotId===CN_CURRENT_SOURCE_SNAPSHOT_ID);
export const CN_NEW_PLANNING_CATALOG=sourceCatalogs.find(c=>c.sourceSnapshotId===CN_NEW_PLANNING_SOURCE_SNAPSHOT_ID);
export const CN_PLANNING_CATALOGS = Object.freeze([
  CN_CURRENT_PLANNING_CATALOG,
  ...sourceCatalogs.filter(c=>c!==CN_CURRENT_PLANNING_CATALOG),
  CN_2243147_PLANNING_CATALOG,
]);
