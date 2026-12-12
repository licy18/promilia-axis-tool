import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { readFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { basename, dirname, resolve } from 'path';

const TEST_INCLUDE = ['src/**/*.{test,spec}.{js,jsx,ts,tsx}'];
const DOM_TEST_INCLUDE = [
  'src/__tests__/features/**/*.{test,spec}.{js,jsx,ts,tsx}',
  'src/__tests__/views/**/*.{test,spec}.{js,jsx,ts,tsx}',
  'src/__tests__/domain/workbenchAnalysisReportPng.test.js',
  'src/__tests__/domain/workbenchProjectFileReceiver.test.js',
];

const EXTERNALIZED_WORKBENCH_JSON_ASSETS = new Set([
  'character-acceptance-catalog.json',
  'character-acceptance-manifest-index.json',
  'characters.json',
  'combat-formula-evidence.json',
  'enemy-level-profiles.json',
  'kibo-passive-mechanics.json',
  'optimization-qualification-catalog.json',
  'soulessence-effect-mechanics.json',
  'workbench-action-status-catalog.json',
  'workbench-kibo-action-catalog.json',
  'workbench-seed.json',
  'workbench-skill-core.json',
  'cn-equipment-catalog.json',
  'cn-equipment-event-effects.json',
  'cnPlanningDodgeSource.json',
  'cnPlayerSwitchSource.json',
  'cn2302423PlanningCatalog.json',
  'cnBattlePropertyDisplay.json',
  'optimization-scenario-policy.json',
  'en-US.json',
  'zh-CN.json',
  'cnPlayablePlanningRoster.json',
  'cnPlanningSupportedE.json',
  'cnPlanningSupportedQE.json',
  'cnPlanningSupportedNormal.json',
    'cnPlanningSupportedEHeavy.json',
    'cnPlanningSupportedQHeavy.json',
    'cnPlanningSupportedNormalHeavy.json',
    'cnPlanningSupportedQNormal.json',
    'cnPlanningSupportedQNormalHeavy.json',
    'cnPlanningSupportedOrdinaryHeavy.json',
    'cnPlanningSupportedEntry.json',
    'cnXiaoyuCultivation.json',
    'cnCharacterCultivationCatalog.json',
    'cnPlanningLoadoutCatalog.json',
    'cnPlanningLoadoutEffects.json',
    'cnPlanningSupportedFreeInput.json',
  'cnPlanningActionPresentation.json',
  'cnPlanningSourceProfiles.json',
  'cnInputControlSource.json',
  'cnCharacterPortraits.json',
  'cnIndependentLifecycleSource.json',
  'cnMainLifecycleSource.json',
  'cn3217420PlanningCatalog.json',
  'cn3217420CultivationCatalog.json',
  'cn3217420LoadoutCatalog.json',
  'cn3217420EnemyCatalog.json',
]);

const WORKBENCH_ANALYSIS_LAZY_MODULES = new Set([
  'CanonicalTraceInspectorPanel.vue',
  'WorkbenchScenarioComparisonDialog.vue',
  'WorkbenchAnalysisReportDialog.vue',
  'ActionRuleDiagnosticsPanel.vue',
  'EffectTimelinePanel.vue',
]);

function groupWorkbenchAnalysisPanels(moduleId) {
  const normalizedId = moduleId.replaceAll('\\', '/');
  // Rollup includes this entry's actual dependency closure in the same chunk;
  // assigning every domain module explicitly also captures unused re-exports.
  if (normalizedId.endsWith('/src/features/workbench/workbenchHeadlessCombatCore.js')) return 'combat-runtime';
  if (
    normalizedId.includes('/src/features/workbench/') &&
    WORKBENCH_ANALYSIS_LAZY_MODULES.has(basename(normalizedId))
  ) {
    return 'workbench-analysis-panels';
  }
  return undefined;
}

function externalizeWorkbenchJsonAssets() {
  const virtualPrefix = '\0external-workbench-json:';
  const virtualSuffix = ':module';
  const sharedLoaderId = `${virtualPrefix}shared-loader`;
  return {
    name: 'externalize-workbench-json-assets',
    apply: 'build',
    enforce: 'pre',
    resolveId(source, importer, options = {}) {
      if (source === sharedLoaderId) return sharedLoaderId;
      if (options.ssr || !importer) return null;
      const sourcePath = source.split('?', 1)[0];
      const fileName = basename(sourcePath);
      if (
        !sourcePath.endsWith('.json') ||
        (!EXTERNALIZED_WORKBENCH_JSON_ASSETS.has(fileName) &&
          !/^cnCharacterSource_[1-9]\d*\.json$/.test(fileName) &&
          !/^pet-source-[1-9]\d*\.json$/.test(fileName))
      ) {
        return null;
      }
      return `${virtualPrefix}${resolve(
        dirname(importer),
        sourcePath
      )}${virtualSuffix}`;
    },
    async load(id) {
      if (id === sharedLoaderId) return [
        'export default async function loadJson(url, name) {',
        '  const response = await fetch(url);',
        "  if (!response.ok) throw new Error('Unable to load ' + name + ': ' + response.status);",
        '  return response.json();',
        '}',
      ].join('\n');
      if (!id.startsWith(virtualPrefix) || !id.endsWith(virtualSuffix)) {
        return null;
      }
      const filePath = id.slice(virtualPrefix.length, -virtualSuffix.length);
      const fileName = basename(filePath);
      const referenceId = this.emitFile({
        type: 'asset',
        name: fileName,
        source: await readFile(filePath),
      });
      return [
        `import loadJson from ${JSON.stringify(sharedLoaderId)};`,
        `const url = import.meta.ROLLUP_FILE_URL_${referenceId};`,
        `export default await loadJson(url, ${JSON.stringify(fileName)});`,
      ].join('\n');
    },
  };
}

function resolveVitestWorkerCount() {
  const configured = Number(process.env.VITEST_MAX_WORKERS);
  // Large generated combat catalogs consume several GB per active worker.
  return Number.isInteger(configured) && configured > 0
    ? configured
    : Math.max(1, Math.min(2, availableParallelism() - 1));
}


const vitestWorkerCount = resolveVitestWorkerCount();

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [externalizeWorkbenchJsonAssets(), vue()],
  worker: {format:'es',plugins:()=>[externalizeWorkbenchJsonAssets()]},
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    target: 'es2022',
    minify: 'terser',
    rollupOptions: {
      output: {
        manualChunks: groupWorkbenchAnalysisPanels,
        onlyExplicitManualChunks: false,
      },
    },
    terserOptions: {
      safari10: false,
      compress: { passes: 2, toplevel: true },
      format: { comments: false },
    },
  },
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'core',
          include: TEST_INCLUDE,
          exclude: DOM_TEST_INCLUDE,
          environment: 'node',
          pool: 'threads',
          maxWorkers: vitestWorkerCount,
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          include: DOM_TEST_INCLUDE,
          environment: 'jsdom',
          pool: 'forks',
          maxWorkers: vitestWorkerCount,
          // Keep jsdom module state and memory out of the core worker pool.
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
