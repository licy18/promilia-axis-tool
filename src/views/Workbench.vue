<template>
  <main
    ref="workbenchRoot"
    class="workbench"
    :class="{ 'cn-compact-workbench': cnCompactWorkbench }"
    :data-theme="cnCompactWorkbench ? cnWorkbenchTheme : undefined"
    :data-cn-mobile-tab="cnCompactWorkbench ? cnMobileTab : undefined"
    :data-cn-planning-mode="isCnPlanning ? 'current-source' : 'legacy-preview'"
    :data-timeline-cursor-frame-index="timelineCursorFrameIndex"
    :data-timeline-playback-running="timelinePlaybackRunning ? 'true' : 'false'"
    :data-timeline-playback-rate="timelinePlaybackRate"
    :data-timeline-playback-range-mode="timelinePlaybackRange.mode"
    :data-timeline-playback-range-start-frame="timelinePlaybackRange.startFrame"
    :data-timeline-playback-range-end-frame="timelinePlaybackRange.endFrame"
    :data-runtime-diagnostics-status="runtimeDiagnosticsStatus"
    :data-runtime-diagnostics-revision="runtimeDiagnosticsRevision"
    :data-canonical-trace-hash="isCnPlanning ? '' : canonicalTraceIndex.traceHash"
    :data-canonical-trace-action-count="isCnPlanning ? '' : canonicalTraceIndex.summary.actionCount"
    :data-machine-axis-import-active="
      machineAxisImportSession ? 'true' : 'false'
    "
    :data-selected-action-count="selectedActionIds.length"
    :data-action-relation-count="actionRelations.length"
    :data-selected-action-relation-id="selectedActionRelationId"
    :data-energy-curve-count="
      isCnPlanning ? 0 : (project.metadata.timelineTopology?.summary?.energyCurveCount ?? 0)
    "
    :data-cycle-boundary-count="cycleBoundaries.length"
    :data-selected-cycle-boundary-id="selectedCycleBoundaryId"
    :data-selected-cycle-section-id="selectedCycleSection?.sectionId || ''"
    :data-workspace-scenario-count="scenarioWorkspace.scenarios.length"
    :data-active-workspace-scenario-id="scenarioWorkspace.activeScenarioId"
    :data-workbench-layout-mode="workbenchLayout.mode"
    :data-workbench-left-panel-width="workbenchLayout.leftPanelWidth"
    :data-workbench-right-panel-width="workbenchLayout.rightPanelWidth"
    :data-workbench-left-panel-collapsed="
      workbenchLayout.leftPanelCollapsed ? 'true' : 'false'
    "
    :data-workbench-right-panel-collapsed="
      workbenchLayout.rightPanelCollapsed ? 'true' : 'false'
    "
    :data-effect-interval-count="isCnPlanning ? 0 : effectIntervalProjection.summary.intervalCount"
    :data-selected-effect-interval-id="selectedEffectIntervalId"
    :data-library-entry-drag-active="
      actionLibraryTimelineEntryDrag?.active ? 'true' : 'false'
    "
    :data-library-entry-drag-target-lane-id="
      actionLibraryTimelineEntryDrag?.targetLaneId ?? ''
    "
    :data-action-placement-mode="actionPlacementMode"
    :data-action-placement-status="
      actionPlacementPreview?.proposal?.status ??
      lastActionPlacementProposal?.status ??
      ''
    "
    :data-action-placement-preview-active="
      actionPlacementPreview?.active ? 'true' : 'false'
    "
    :data-timeline-fragment-count="workbenchTimelineFragments.length"
  >
    <nav class="top-nav">
      <div class="workbench-brand" aria-label="蓝色星原排轴工作台">
        <Aim class="nav-icon" />
        <span class="workbench-brand-title">蓝色星原排轴</span>
        <span
          v-if="cnCompactWorkbench"
          class="cn-nav-version-badge"
          data-testid="cn-nav-version-badge"
        >
          {{ cnPlanning.source?.dataBuild === '35102511' ? '正式服' : '公测' }} {{ cnPlanning.source?.dataBuild || '3217420' }}
        </span>
      </div>
      <div class="nav-side">
        <button v-if="cnCalculationRunning" type="button" class="nav-button" data-testid="cancel-cn-calculation" @click="cancelCnCalculation">取消计算</button>
        <span class="draft-status" data-testid="workbench-draft-status">{{
          draftStatus
        }}</span>
        <div class="nav-actions">
          <button
            class="nav-button icon-only secondary"
            :data-history-count="workbenchHistoryView.undoCount"
            data-testid="workbench-undo-edit"
            type="button"
            aria-keyshortcuts="Control+Z Meta+Z"
            :disabled="!workbenchHistoryView.canUndo"
            data-cn-tooltip="撤销上一步编辑"
            aria-label="撤销上一步编辑"
            @click="undoWorkbenchEdit"
          >
            <ArrowLeft class="button-icon" />
          </button>
          <button
            class="nav-button icon-only secondary"
            :data-history-count="workbenchHistoryView.redoCount"
            data-testid="workbench-redo-edit"
            type="button"
            aria-keyshortcuts="Control+Y Meta+Y Control+Shift+Z Meta+Shift+Z"
            :disabled="!workbenchHistoryView.canRedo"
            data-cn-tooltip="重做上一步编辑"
            aria-label="重做上一步编辑"
            @click="redoWorkbenchEdit"
          >
            <ArrowRight class="button-icon" />
          </button>
          <button
            class="nav-button"
            data-testid="workbench-save-draft"
            type="button"
            :data-cn-tooltip="cnCompactWorkbench ? '保存草稿 (Ctrl+S / ⌘S)' : '保存草稿'"
            :aria-keyshortcuts="cnCompactWorkbench ? 'Control+S Meta+S' : undefined"
            @click="saveDraft"
          >
            <Document class="button-icon" />
            <span>保存</span>
          </button>
          <button
            class="nav-button run-command"
            data-testid="workbench-open-runtime"
            type="button"
            :disabled="isCnPlanning ? (!cnRecoveredReplay && (!cnPlanningCalculationSupport.supported || cnCalculationRunning || cnFormalEntryLocked)) : !mainFlowCommandSurface.openRuntimeResults.view.enabled"
            :data-cn-tooltip="isCnPlanning && cnFormalEntryLocked ? (cnDragLiveActive || cnMovePreview?.active || actionLibraryTimelineEntryDrag?.active ? '拖动实时预览中，松手后再查看完整战报' : cnActiveEditOverlay ? '当前存在待修正动作（部分结算），修正全部冲突后可查看完整战报' : '当前为待重算的部分结算参照，请先点击「立即计算」完成核验') : undefined"
            @click="
              cnRecoveredReplay ? openCnRecoveredClockReport() : isCnPlanning ? (cnCompactWorkbench ? openCnCombatReportWithLens() : runCnPlanningCalculation()) : dispatchWorkbenchFlowAction(
                mainFlowCommandSurface.openRuntimeResults.action
              )
            "
          >
            <TrendCharts class="button-icon" />
            <span>{{ cnCompactWorkbench ? '战报' : isCnPlanning ? '参考计算' : '运行' }}</span>
          </button>
          <button v-if="IS_CN_PUBLIC_BETA && cnCompactWorkbench" ref="cnAutoSearchButton"
            type="button" class="nav-button secondary" aria-haspopup="dialog" data-testid="cn-open-auto-search"
            @click="openCnAutoSearch">自动搜轴</button>
          <button
            v-if="cnCompactWorkbench"
            class="nav-button secondary cn-theme-toggle"
            type="button"
            :data-cn-tooltip="cnWorkbenchTheme === 'light' ? '切换至暗夜典籍主题' : '切换至宣纸亮色主题'"
            :aria-label="cnWorkbenchTheme === 'light' ? '切换至暗夜典籍主题' : '切换至宣纸亮色主题'"
            :aria-pressed="cnWorkbenchTheme === 'dark'"
            data-testid="cn-theme-toggle"
            @click="toggleCnWorkbenchTheme"
          >
            <span aria-hidden="true">{{ cnWorkbenchTheme === 'light' ? '☀' : '☾' }}</span>
            <span>{{ cnWorkbenchTheme === 'light' ? '宣纸' : '暗夜' }}</span>
          </button>
          <button v-if="cnCompactWorkbench" ref="cnLabButton" class="nav-button secondary" type="button"
            data-cn-tooltip="实验室" aria-label="实验室" data-testid="workbench-open-battle-lab" @click="openCnBattleLab">
            <DataAnalysis class="button-icon" />
            <span>实验室</span>
          </button>
          <button v-if="cnCompactWorkbench" class="nav-button secondary" type="button"
            data-cn-tooltip="示例轴、预设与工作区方案" aria-label="示例与预设" data-testid="cn-nav-presets" @click="openWorkbenchPresetLibrary">
            <FolderOpened class="button-icon" />
            <span>预设</span>
          </button>
          <button v-if="cnCompactWorkbench" ref="cnTeamBonusButton" class="nav-button secondary cn-team-bonus-button"
            type="button" data-testid="cn-open-team-bonus" @click="cnTeamBonusOpen = true">
            <span>图腾·图鉴</span>
            <small v-if="cnTeamBonusConfiguredCount" class="cn-team-bonus-count" :aria-label="`${cnTeamBonusConfiguredCount} 项已配置`" :data-cn-tooltip="`${cnTeamBonusConfiguredCount} 项已配置`">{{ cnTeamBonusConfiguredCount }}</small>
          </button>
          <button
            v-if="!cnCompactWorkbench"
            class="nav-button icon-only secondary"
            :class="{ active: timelinePlaybackRunning }"
            data-testid="workbench-top-playback-toggle"
            type="button"
            :data-cn-tooltip="timelinePlaybackRunning ? '暂停时间轴' : '播放时间轴'"
            :aria-label="timelinePlaybackRunning ? '暂停时间轴' : '播放时间轴'"
            @click="toggleTimelinePlayback"
          >
            <VideoPause v-if="timelinePlaybackRunning" class="button-icon" />
            <VideoPlay v-else class="button-icon" />
          </button>
          <details class="project-menu" data-testid="workbench-project-menu">
            <summary data-cn-tooltip="项目与高级功能" aria-label="项目">
              <FolderOpened class="button-icon" />
              <span>项目</span>
              <ArrowDown class="menu-chevron" />
            </summary>
            <div class="project-menu-panel">
              <button
                data-testid="workbench-open-presets"
                type="button"
                @click="openWorkbenchPresetLibrary"
              >
                <FolderOpened class="button-icon" />
                <span>预设库</span>
              </button>
              <button
                data-testid="workbench-open-comparison"
                type="button"
                @click="openScenarioComparison"
              >
                <TrendCharts class="button-icon" />
                <span>方案对比</span>
              </button>
              <button
                v-if="!IS_CN_BOSS_RELEASE"
                data-testid="workbench-open-machine-axis"
                type="button"
                @click="openWorkbenchMachineAxisDialog"
              >
                <Document class="button-icon" />
                <span>Machine Axis</span>
              </button>
              <button
                data-testid="workbench-export-project"
                type="button"
                @click="exportProjectFile"
              >
                <Download class="button-icon" />
                <span>导出 JSON</span>
              </button>
              <button
                :data-exporting="pngExporting ? 'true' : 'false'"
                data-testid="workbench-export-project-png"
                type="button"
                :disabled="pngExporting || (isCnPlanning && (cnPlanningSource.status !== 'ready' || cnFormalEntryLocked))"
                :data-cn-tooltip="isCnPlanning && cnFormalEntryLocked ? (cnDragLiveActive || cnMovePreview?.active || actionLibraryTimelineEntryDrag?.active ? '拖动实时预览中，松手后再导出正式 PNG' : cnActiveEditOverlay ? '当前存在待修正动作（部分结算），修正全部冲突后可导出正式 PNG' : '当前为待重算的部分结算参照，请先点击「立即计算」完成核验后再导出正式 PNG') : undefined"
                @click="exportProjectPng"
              >
                <Picture class="button-icon" />
                <span>{{ pngExporting ? '正在导出' : '导出 PNG' }}</span>
              </button>
              <button
                data-testid="workbench-import-project"
                type="button"
                @click="openProjectImport"
              >
                <Upload class="button-icon" />
                <span>导入项目</span>
              </button>
              <button
                :data-share-url="projectShareUrl"
                data-testid="workbench-share-project"
                type="button"
                @click="copyProjectShareLink"
              >
                <LinkIcon class="button-icon" />
                <span>分享链接</span>
              </button>
              <button
                data-testid="workbench-reset-draft"
                type="button"
                @click="resetDraft"
              >
                <Refresh class="button-icon" />
                <span>重置方案</span>
              </button>
              <div class="project-menu-status">
                <span>真实数据</span>
                <span>Schema v{{ project.schemaVersion }}</span>
                <span>{{ isCnPlanning ? '数值未计算' : simulationResult.summary.formulaVersion }}</span>
              </div>
            </div>
          </details>
          <input
            ref="projectImportInput"
            class="project-import-input"
            data-testid="workbench-import-project-file"
            type="file"
            accept=".json,.jsonl,.ndjson,.promilia-workbench.json,.png,application/json,application/x-ndjson,image/png"
            @change="importProjectFile"
          />
        </div>
      </div>
    </nav>

    <div v-if="!cnCompactWorkbench" class="cn-planning-switch" data-testid="workbench-planning-switch">
      <span>{{ isCnPlanning ? `${cnPlanningVersionLabel}当前来源 · ${cnTimelineStatus==='ready'?'本轴已计算':cnTimelineStatus==='running'?'正在更新占轴':cnTimelineStatus==='blocked'?'输入待修正':'占轴待计算'}` : '二测历史预览 · BWiki seed' }}</span>
      <button v-if="!isCnPlanning" type="button" data-testid="workbench-enter-cn-planning" :disabled="actionDrafts.length > 0" :data-cn-tooltip="actionDrafts.length ? '请先新建空方案，避免覆盖当前动作' : '进入当前来源规划'" @click="enterCnPlanning">进入当前来源规划（空方案）</button>
      <button v-else-if="!IS_CN_BOSS_RELEASE" type="button" data-testid="workbench-leave-cn-planning" @click="leaveCnPlanning">返回二测预览（清空本方案）</button>
    </div>
    <div v-if="cnCompactWorkbench" class="cn-unified-subbar" data-testid="cn-unified-subbar">
      <WorkbenchScenarioBar
        :workspace="scenarioWorkspace"
        :max-scenarios="MAX_WORKBENCH_SCENARIOS"
        :compact="true"
        :embedded="true"
        @switch="switchWorkspaceScenario"
        @add="addWorkspaceScenario"
        @duplicate="duplicateWorkspaceScenario"
        @rename="renameWorkspaceScenario"
        @delete="deleteWorkspaceScenario"
      />
      <CnResultStrip
        :report="cnFullReportViewState.displayReport"
        :preserved-report="cnPreservedStaleReport"
        :recovered-report="cnRecoveredClockReport"
        :edit-overlay="cnActiveEditOverlay"
        :partial="Boolean(cnActiveEditOverlay)"
        :partial-diagnostics="cnFullReportViewState.diagnostics"
        :clock-basis="cnClockBasis"
        :window-ms="cnScoreWindowMs"
        :crit-mode="cnCritMode"
        :crit-seed="cnCritSeed"
        :recovered-locked="Boolean(cnRecoveredReplay)"
        :loading="cnCalculationRunning || cnFullReportRefreshing"
        :blocked="cnFullReportViewState.blocked"
        :stale="cnFullReportViewState.stale"
        :error-message="cnFullReportViewState.errorMessage"
        :empty="cnFullReportViewState.status === 'empty'"
        :auto-calc="cnAutoCalc"
        :embedded="true"
        :formal-locked="cnDragLiveActive || Boolean(cnMovePreview?.active) || Boolean(actionLibraryTimelineEntryDrag?.active)"
        :disabled="!cnRecoveredReplay && (!cnPlanningCalculationSupport.supported || cnCalculationRunning || cnDragLiveActive || Boolean(cnMovePreview?.active) || Boolean(actionLibraryTimelineEntryDrag?.active))"
        :status-reason="cnFullReportViewState.errorMessage || cnFullReportViewState.partialError || cnUnlocatedIssue"
        @update:crit-mode="updateCnCritMode"
        @update:crit-seed="updateCnCritSeed"
        @update:auto-calc="cnAutoCalc = $event"
        @update:clock-basis="cnClockBasis = $event"
        @calculate="handleCnStripCalculate"
        @favorite="openWorkbenchPresetLibrary"
        @focus-diagnostic="focusCnEditDiagnostic"
      />
    </div>
    <WorkbenchScenarioBar
      v-else
      :workspace="scenarioWorkspace"
      :max-scenarios="MAX_WORKBENCH_SCENARIOS"
      :compact="false"
      @switch="switchWorkspaceScenario"
      @add="addWorkspaceScenario"
      @duplicate="duplicateWorkspaceScenario"
      @rename="renameWorkspaceScenario"
      @delete="deleteWorkspaceScenario"
    />

    <WorkbenchLoadoutPicker
      v-if="!isCnPlanning && loadoutPickerRequest"
      :request="loadoutPickerRequest"
      :characters="workbenchSeed.gameData.characters"
      :enemies="gameData.enemies"
      :team-slots="teamSlots"
      @catalog-loaded="installLoadoutDetailCatalog"
      @select="applyLoadoutPickerSelection"
      @close="closeLoadoutPicker"
    />

    <WorkbenchPresetLibraryDialog
      v-if="!isCnPlanning || presetDialogVisible"
      :visible="presetDialogVisible"
      :presets="workbenchPresets"
      :default-name="project.name"
      :current-summary="currentWorkbenchPresetSummary"
      :quick-start-examples="cnCompactWorkbench ? CN_BOSS_RELEASE_EXAMPLES : []"
      :workspace-scenarios="cnCompactWorkbench ? scenarioWorkspace.scenarios : []"
      :active-scenario-id="scenarioWorkspace.activeScenarioId"
      @close="closeWorkbenchPresetLibrary"
      @save-preset="saveCurrentWorkbenchPreset"
      @load-preset="loadWorkbenchPreset"
      @duplicate-preset="duplicateWorkbenchPresetEntry"
      @delete-preset="deleteWorkbenchPresetEntry"
      @load-example="id => { closeWorkbenchPresetLibrary(); loadCnBossExample(id); }"
      @switch-scenario="id => { closeWorkbenchPresetLibrary(); switchWorkspaceScenario(id); }"
    />

    <WorkbenchMachineAxisDialog
      v-if="!IS_CN_BOSS_RELEASE && !isCnPlanning"
      :visible="machineAxisDialogVisible"
      :diagnostics="machineAxisImportDiagnostics"
      :hashes="canonicalSimulation.hashes"
      :summary="machineAxisDialogSummary"
      :status="machineAxisDialogStatus"
      @close="closeWorkbenchMachineAxisDialog"
      @import-file="openProjectImport"
      @load-fixture="loadM11bMachineAxisFixture"
      @export="exportCurrentMachineAxis"
    />

    <WorkbenchScenarioComparisonDialog
      v-if="comparisonDialogVisible"
      :visible="comparisonDialogVisible"
      :presets="workbenchPresets"
      :workspace-scenarios="scenarioWorkspace.scenarios"
      :active-workspace-scenario-id="scenarioWorkspace.activeScenarioId"
      :baseline-source="comparisonBaselineSource"
      :comparison="scenarioComparison"
      @close="closeScenarioComparison"
      @select-workspace-scenario="selectScenarioComparisonWorkspaceScenario"
      @select-preset="selectScenarioComparisonPreset"
      @capture-current="captureCurrentScenarioComparisonBaseline"
      @import-baseline="importScenarioComparisonBaseline"
      @select-window="selectScenarioComparisonWindow"
      @locate-action="locateScenarioComparisonAction"
      @export-report="exportScenarioComparisonAnalysisReport"
    />

    <CnAutoSearchModal v-if="cnAutoSearchSession"
      :seed-project="cnAutoSearchSession.project"
      :blocked-reason="cnAutoSearchSession.blockedReason"
      :team-label="cnAutoSearchSession.teamLabel"
      :enemy-label="cnAutoSearchSession.enemyLabel"
      :crit-label="cnAutoSearchSession.critLabel"
      :theme="cnWorkbenchTheme" :opener="cnAutoSearchButton"
      @close="cnAutoSearchSession = null"
      @apply="applyCnAutoSearchCandidate" @export="downloadCnAutoSearchCandidate"
    />
    <CnCombatReportDialog
      v-if="cnActiveCombatReport"
      v-model:window-ms="cnScoreWindowMs"
      :report="cnActiveCombatReport"
      :report-revision="cnActiveCombatReportRevision"
      :recovered="cnShowingRecoveredClockReport"
      :recomputed="cnReportRecomputed"
      :input-origin="cnReportInputOrigin"
      :theme="cnCompactWorkbench ? cnWorkbenchTheme : 'dark'"
      :crit-mode="cnCombatReportDialogCrit.critMode"
      :crit-seed="cnCombatReportDialogCrit.critSeed"
      :crit-locked="cnCombatReportDialogCrit.critLocked"
      :crit-locked-reason="cnCombatReportDialogCrit.critLockedReason"
      :initial-lens="cnReportInitialLens"
      :actors="cnPlanningActors"
      @update:crit-mode="handleCnReportDialogCritMode"
      @update:crit-seed="handleCnReportDialogCritSeed"
      @open-replay-log="openRawCnReplayReport"
      @open-graph="openCnHitOriginGraph"
      @close="closeCnCombatReport"
    />
    <CnHitOriginGraphDialog
      v-if="cnHitOriginGraphSession"
      :report="cnHitOriginGraphSession.report"
      :report-revision="cnHitOriginGraphSession.reportRevision"
      :selection="cnHitOriginGraphSession.selection"
      :origin="cnHitOriginGraphSession.origin"
      :opener="cnHitOriginGraphSession.opener"
      :initial-node-id="cnHitOriginGraphSession.nodeId"
      :theme="cnCompactWorkbench ? cnWorkbenchTheme : 'dark'"
      :actors="cnPlanningActors"
      :actions="cnPlanningActions"
      :can-locate-in-workbench="cnHitOriginGraphCanLocate"
      :locate-disabled-reason="cnHitOriginGraphLocateDisabledReason"
      :resolve-locate-target="resolveCnHitOriginLocateTarget"
      @locate-source="handleCnHitOriginLocateSource"
      @close="closeCnHitOriginGraph"
    />
    <CnActorPanelDetailModal
      v-if="cnActorPanelDetail"
      :detail="cnActorPanelDetail"
      :theme="cnWorkbenchTheme"
      :opener="cnPanelDetailOpener"
      @close="closeCnActorPanelDetail"
    />
    <CnTeamBonusModal
      v-if="cnCompactWorkbench"
      :visible="cnTeamBonusOpen"
      :opener="cnTeamBonusButton"
      :theme="cnWorkbenchTheme"
      :locked="Boolean(cnRecoveredReplay)"
      :totem-recipient-count="cnTotemRecipientCount"
      :team-member-count="cnPlanningActors.length"
      :pet-deployments="cnCurrentPetDeployments"
      :pets="cnPlanningPets"
      :cn-home-totems="cnHomeTotems"
      :cn-pet-codex="cnPetCodex"
      @update-totems="updateCnTeamBonus('cnHomeTotems', $event)"
      @update-codex="updateCnTeamBonus('cnPetCodex', $event)"
      @close="closeCnTeamBonus"
    />
    <CnDirectLoadoutModal
      v-if="cnCompactWorkbench"
      :visible="cnDirectLoadoutModal.open"
      :theme="cnWorkbenchTheme"
      :mode="cnDirectLoadoutModal.mode"
      :initial-equip-slot-id="cnDirectLoadoutModal.initialEquipSlotId"
      :character-id="cnDirectLoadoutModalCharacterId"
      :character-name="cnDirectLoadoutModalCharacterName"
      :team-actors="cnPlanningActors"
      :baseline="cnDirectLoadoutModalBaseline"
      :support="cnDirectLoadoutModalSupport"
      :source-snapshot-id="cnPlanning.source?.sourceSnapshotId"
      :public-source="isPublicCnPlanning"
      :catalog="cnPlanningLoadoutCatalog"
      :load-error="cnPlanningLoadoutError"
      :resolved-effects="cnDirectLoadoutModalResolvedEffects"
      :pets="cnPlanningPets"
      :pet-selection="cnDirectLoadoutPetSelection"
      :active-pet="cnDirectLoadoutActivePet"
      :hero-element="cnDirectLoadoutHeroElement"
      :panel-cultivation="isPublicCnPlanning"
      :cultivation-locked="Boolean(cnRecoveredReplay || cnDirectLoadoutModalBaseline.capturedOpeningPanel)"
      @close="closeCnDirectLoadoutModal"
      @select-actor="handleCnDirectLoadoutSelectActor"
      @load-catalog="loadCnPlanningLoadoutCatalog"
      @update-baseline="handleCnDirectLoadoutUpdateBaseline"
      @update-pet="handleCnDirectLoadoutUpdatePet"
    />
    <Teleport to="body">
      <div
        v-if="cnCombatReport && ['refreshing', 'error', 'stale'].includes(cnCombatReportSyncState.status)"
        class="cn-combat-report-sync-banner"
        :class="`is-${cnCombatReportSyncState.status}`"
        :data-sync-status="cnCombatReportSyncState.status"
        role="status"
        data-testid="cn-combat-report-sync-banner"
      >
        <span>{{ cnCombatReportSyncState.message }}</span>
        <button
          v-if="cnCombatReportSyncState.status !== 'refreshing'"
          type="button"
          class="cn-sync-retry-btn"
          :disabled="!cnPlanningCalculationSupport.supported || cnCalculationRunning"
          data-testid="cn-combat-report-sync-retry"
          @click="runCnPlanningCalculation({ openReport: true })"
        >
          重新计算
        </button>
      </div>
    </Teleport>
    <CnBattleLabDialog v-if="cnLabStarted" :open="cnLabOpen" :prepare-input="prepareCnPlanningInputSnapshot"
      :heroes="cnAvailableHeroes" :pets="cnPlanningPets" :loadout-catalog="cnPlanningLoadoutCatalog"
      :create-axis="isPublicCnPlanning ? importCnRecoveredAxis : undefined" :attached-log="cnRecoveredLog" :open-log="cnLabOpenLog"
      :planning-catalog="isPublicCnPlanning ? cnPlanningSource.catalog : null"
      :loadout-error="cnPlanningLoadoutError" @close="closeCnBattleLab" @load-catalog="loadCnPlanningLoadoutCatalog" />
    <WorkbenchAnalysisReportDialog
      v-if="analysisReportDialogVisible"
      ref="analysisReportDialog"
      :visible="analysisReportDialogVisible"
      :report="importedAnalysisReport"
      :validation="importedAnalysisReportValidation"
      :reproducibility-audit="analysisReportReproducibilityAudit"
      :exporting-png="analysisReportPngExporting"
      @close="closeAnalysisReport"
      @locate-source="locateImportedAnalysisReportSource"
      @export-json="exportImportedAnalysisReportJson"
      @export-png="exportImportedAnalysisReportPng"
    />

    <WorkbenchActionContextMenu
      :mode="actionContextMenu.kind"
      :visible="actionContextMenu.visible"
      :x="actionContextMenu.x"
      :y="actionContextMenu.y"
      :selected-count="selectedActionIds.length"
      :clipboard-count="actionClipboard?.actions?.length ?? 0"
      :can-add-cycle-boundary="!isCnPlanning && canAddCycleBoundaryAtContextTime"
      :nudge-label="isCnPlanning ? '20ms' : '1 帧'"
      @close="closeActionContextMenu"
      @copy="copySelectedActions"
      @paste="
        pasteSelectedActions({ targetStartMs: actionContextMenu.targetStartMs })
      "
      @nudge-left="shiftSelectedActions({ offsetMs: -(isCnPlanning ? CN_PLANNING_INPUT_STEP_MS : frameToMs(1)) })"
      @nudge-right="shiftSelectedActions({ offsetMs: isCnPlanning ? CN_PLANNING_INPUT_STEP_MS : frameToMs(1) })"
      @delete="deleteSelectedActions"
      @delete-relation="deleteActionRelation(selectedActionRelationId)"
      @add-cycle-boundary="addCycleBoundary(actionContextMenu.targetStartMs)"
      @delete-cycle-boundary="deleteCycleBoundary(selectedCycleBoundaryId)"
    />

    <CnBossReleasePanel v-if="IS_CN_BOSS_RELEASE && !cnCompactWorkbench" @load-example="loadCnBossExample" />
    <section v-if="isCnPlanning" ref="workbenchGrid" class="workbench-grid cn-planning-workspace"
      :class="[workbenchLayoutClasses, { 'inspector-open': cnInspectorMode, 'no-actors': !cnPlanningActorSelected, 'has-right-analysis': cnCompactWorkbench }]"
      :data-cn-mobile-tab="cnCompactWorkbench ? cnMobileTab : undefined"
      :style="workbenchLayoutStyle" data-testid="workbench-cn-planning-workspace">
      <p v-if="cnPlanningSource.status !== 'ready'" data-testid="workbench-cn-source-error">来源不可用：{{ cnPlanningSource.issues.join('；') }}。不会回落到二测目录。</p>
      <template v-else>
        <template v-if="cnPlanningActorSelected">
          <ActionLibraryPanel
            :id="cnCompactWorkbench ? 'cn-action-library' : undefined"
            :compact-planning="cnCompactWorkbench"
            :actor="cnPlanningActors.find(actor => actor.characterId === cnPlanningActiveHero.characterId)" :actors="cnPlanningActors" :skills="[]"
            :actions="cnPlanningActions" :action-count-summary="cnActionCountSummary" :active-actor-character-id="cnPlanningActiveHero.characterId"
            :selected-action-id="selectedActionId" :selected-action-ids="selectedActionIds"
            :planning-catalog="cnPlanningActionCatalog"
            :dragging-entry-key="cnDraggingLibraryEntryKey"
            @add-skill-action="requestCnPlanningAction" @add-switch-action="requestCnPlanningSwitch" @select-action="selectAction"
            @select-action-group="selectActionGroup" @open-action-context-menu="openActionContextMenu" @delete-selected-actions="deleteSelectedActions"
            @copy-action-batch="copyActionBatch" @delete-action-batch="deleteActionBatch" @shift-action-batch="shiftActionBatch" @align-action-batch="alignActionBatch"
            @update-active-actor="selectCnPlanningActor" @copy-action="copyAction" @delete-action="deleteAction"
            @begin-timeline-entry-drag="beginActionLibraryEntryPointerDrag"
            @pointerdown.capture="consumedLibraryPointerId = null"
            @click.capture="suppressLibraryDragClick"
          >
            <template v-if="cnCompactWorkbench && !workbenchLayout.leftPanelCollapsed" #header-actions>
              <button
                type="button"
                class="cn-library-collapse-btn"
                data-testid="cn-action-library-toggle"
                :aria-expanded="true"
                aria-controls="cn-action-library"
                data-cn-tooltip="收起动作库"
                aria-label="收起动作库"
                @click="toggleWorkbenchLayoutSide('left')"
              >
                «
              </button>
            </template>
            <template v-if="cnCompactWorkbench && cnPlanningActors.length > 1" #switch-extra>
              <button
                type="button"
                class="cn-switch-settings-btn"
                data-testid="cn-workbench-switch"
                :aria-expanded="cnInspectorMode === 'switch'"
                data-cn-tooltip="切人与初始前台设置"
                aria-label="切人与初始前台设置"
                @click="toggleCnInspector('switch')"
              >
                ⚙
              </button>
            </template>
            <template v-if="cnCompactWorkbench" #footer>
              <CnEnemySummaryCard
                :name="cnEnemySummary.name"
                :level="cnEnemySummary.level"
                :max-hp="cnEnemySummary.maxHp"
                :defense="cnEnemySummary.defense"
                :toughness="cnEnemySummary.toughness"
                :abyss-tag="cnEnemySummary.abyssTag"
                :active="cnInspectorMode === 'target'"
                @open-config="toggleCnInspector('target')"
              />
            </template>
          </ActionLibraryPanel>
          <div class="workspace-resizer workspace-resizer-left" role="separator" aria-label="调整动作库宽度" aria-orientation="vertical" tabindex="0" data-testid="workbench-left-resizer"
            @pointerdown="beginWorkbenchLayoutResize('left', $event)" @dblclick="resetWorkbenchLayoutPanel('left')" @keydown.stop="handleWorkbenchLayoutResizeKey('left', $event)"></div>
        </template>
        <div class="primary-flow" data-testid="workbench-primary-flow">
          <button
            v-if="cnCompactWorkbench && cnPlanningActorSelected && workbenchLayout.leftPanelCollapsed"
            type="button"
            class="cn-tool-button cn-library-expand-btn"
            data-testid="cn-action-library-toggle"
            :aria-expanded="false"
            aria-controls="cn-action-library"
            data-cn-tooltip="展开动作库"
            @click="toggleWorkbenchLayoutSide('left')"
          >
            <Collection class="button-icon" />
            <span>» 动作库</span>
          </button>
          <p v-if="!cnCompactWorkbench && !cnPlanningActions.length" data-testid="workbench-cn-empty-axis">当前轴为空；从动作库点击或拖入动作。</p>
          <CnQuickStartEmpty
            v-if="cnCompactWorkbench && !cnPlanningActions.length && !cnRecoveredReplay"
            :source-snapshot-id="cnPlanning.source?.sourceSnapshotId || ''"
            @quick-start="handleCnQuickStart"
            @open-presets="openWorkbenchPresetLibrary"
            @open-lab="openCnBattleLab"
          />
          <TimelineGridPreview
            ref="cnTimelineGrid"
            class="timeline-area"
            :compact-planning="cnCompactWorkbench"
            planning-mode :actors="cnPlanningActors" :characters="[]" :actions="cnPlanningActions"
            :timeline-topology="cnPlanningTimelineTopology" :kibos="cnPlanningPets"
            :planning-preview="cnMovePreviewDisplay"
            :planning-conflicts="cnConflictActions"
            :cn-action-diagnostics-by-id="cnActionDiagnosticsById"
            :planning-review="cnTimelineReviewPresentation" :selected-review-ids="cnTimelineReviewIds"
            :clock-trace="cnTimelineClockTrace"
            :clock-skill-names="cnTimelineClockSkillNames"
            :recorded-pause-windows="cnTimelineRecordedPauses"
            :enemy="cnVisibleTimelineReview?.enemy"
            :effect-intervals="cnTimelineReviewLayers.effects ? cnVisibleTimelineReview?.effectIntervals : undefined"
            :runtime-state-curves="cnTimelineReviewLayers.curves ? cnVisibleTimelineReview?.runtimeStateCurves : undefined"
            :action-readiness-timeline="cnTimelineReviewReadiness"
            :cn-timeline-overlays="cnCompactWorkbench ? cnDisplayTimelineOverlays : null"
            :cn-stance-windows="cnCompactWorkbench ? cnDisplayStanceWindows : []"
            :cn-resource-curves="cnCompactWorkbench ? cnDisplayResourceCurves : null"
            :cn-special-resource-curves="cnCompactWorkbench ? cnDisplaySpecialResourceState.curves : []"
            :cn-special-resource-is-baseline="cnCompactWorkbench ? cnDisplaySpecialResourceState.isBaseline : true"
            :cn-curves-status="cnCompactWorkbench ? cnCurvesStatus : 'ready'"
            :cn-default-hits="cnCompactWorkbench ? cnDefaultTimelineHits : null"
            :cn-overlay-layers="cnOverlayLayers"
            :cn-track-density="cnTrackDensity"
            :cn-focus-item="cnFocusItem"
            :cn-curves-collapsed="cnCurvesCollapsed"
            :cn-lane-headers="cnCompactWorkbench ? cnLaneHeaderSummaries : null"
            :cn-reorder-disabled="Boolean(cnRecoveredReplay)"
            :cn-energy-disabled="Boolean(cnRecoveredReplay)"
            :cn-pet-energy-context-key="scenarioWorkspace.activeScenarioId"
            :opening-character-id="cnPlanningSwitchPlan.initialCharacterId ?? cnPlanningActors[0]?.characterId ?? null"
            :planning-context-key="`${scenarioWorkspace.activeScenarioId}:${cnTimelineInputKey}`"
            :zoom-reset-key="scenarioWorkspace.activeScenarioId"
            :snap-ms="CN_PLANNING_INPUT_STEP_MS"
            :planning-switch-markers="cnPlanningSwitchState.markers"
            :cn-handoff-guides="cnActiveHandoffGuides"
            :cn-handoff-prefix-key="cnActiveHandoffPrefixKey"
            :cn-handoff-prefix-keys="cnActiveHandoffPrefixKeys"
            :cn-static-handoff-catalog="isPublicCnPlanning && !cnRecoveredReplay"
            :cn-static-handoff-hints="cnStaticHandoffHints"
            :cn-planning-report="cnRecoveredReplay ? null : cnTimelineReport"
            :cn-planning-report-current="cnTimelineReportKey === cnTimelineInputKey"
            :cn-settled-report="cnCompactWorkbench ? cnSettledDisplayReport : null"
            :cn-planning-source-snapshot-id="cnPlanning.source?.sourceSnapshotId || ''"
            :cn-planning-baseline="cnPlanningExecutionBaseline"
            :cn-planning-baselines-by-character="cnPlanningBaselinesByCharacter"
            :first-lethal="cnTimelineFirstLethal"
            :clock-basis="cnClockBasis"
            :controlled-actor-timeline="cnPlanningControlledActorTimeline"
            :timeline-entry-catalog="cnPlanningTimelineEntries" :timeline-entry-default-actor-id="cnPlanningLibraryActorId"
            :external-timeline-entry-drag="actionLibraryTimelineEntryDrag"
            :duration-ms="timelineDurationMs" :selected-action-id="selectedActionId"
            :cursor-frame-index="timelineCursorFrameIndex" :playback-running="timelinePlaybackRunning"
            :playback-rate="timelinePlaybackRate" :playback-range="timelinePlaybackRange"
            :box-selection-mode="boxSelectionMode"
            :selected-action-ids="selectedActionIds" :active-actor-character-id="cnPlanningActiveHero?.characterId"
            @select-action="selectAction" @move-selected-actions="moveCnPlanningActions"
            @shift-selected-actions="shiftSelectedActions"
            @select-action-group="selectActionGroup"
            @open-action-context-menu="openActionContextMenu"
            @insert-timeline-entry="insertTimelineEntry"
            @open-loadout-picker="openCnPlanningLaneControl"
            @copy-action="copyAction" @delete-action="deleteAction" @delete-selected-actions="deleteSelectedActions"
            @select-identity="selectCnLaneIdentity"
            @select-timeline-frame="selectTimelineFrame" @toggle-timeline-playback="toggleTimelinePlayback"
            @step-timeline-frame="stepTimelinePlaybackFrame" @update-playback-rate="updateTimelinePlaybackRate"
            @update-duration="updateTimelineDuration" @toggle-box-selection-mode="toggleBoxSelectionMode"
            @preview-action-placement="previewCnPlanningMove" @clear-action-placement-preview="clearCnPlanningMovePreview"
            @refresh-library-drop="refreshActionLibraryDrop"
            @select-timeline-review="selectCnTimelineReview"
            @select-focus-item="selectCnFocusItem"
            @open-hit-graph="openCnHitOriginGraph"
            @update:cn-curves-collapsed="cnCurvesCollapsed = $event"
            @update-cn-initial-energy="handleCnLaneUpdateInitialEnergy"
            @update-cn-pet-initial-energy="handleCnLaneUpdatePetInitialEnergy"
            @update-cn-special-resource="handleCnLaneUpdateSpecialResource"
            @open-cn-drawer="handleCnLaneOpenDrawer"
            @open-cn-panel-detail="openCnActorPanelDetail"
            @reorder-cn-team-slot="handleCnLaneReorderSlot"
          >
            <template v-if="cnCompactWorkbench" #character-picker="{ lane }">
              <CnPlanningCharacterSelect :index="lane.identity.slotIndex" :slots="teamSlots" :heroes="cnAvailableHeroes"
                :source-snapshot-id="cnPlanning.source?.sourceSnapshotId"
                @change-slot="setCnPlanningTeamSlot" />
            </template>
            <template v-if="cnCompactWorkbench && IS_CN_BOSS_RELEASE" #kibo-picker="{ lane }">
              <span class="cn-kibo-picker-host">
                <button
                  type="button"
                  class="cn-entity-picker-trigger"
                  :disabled="!lane.actorId"
                  :aria-label="`队伍位置 ${lane.identity.slotIndex + 1}奇波${lane.identity.kiboName ? `（当前：${lane.identity.kiboName}）` : ''}`"
                  aria-haspopup="dialog"
                  :aria-expanded="cnDirectLoadoutModal.open && cnDirectLoadoutModal.mode === 'pet' && Number(cnDirectLoadoutModal.characterId) === Number(lane.identity.characterId)"
                  :data-testid="`cn-kibo-picker-trigger-${lane.identity.slotIndex}`"
                  @click.stop="openCnKiboDirectModal(lane.identity.characterId)"
                />
                <select
                  class="cn-sr-only"
                  tabindex="-1"
                  :aria-label="`队伍位置 ${lane.identity.slotIndex + 1}奇波`"
                  :disabled="!lane.actorId"
                  :value="lane.identity.kiboId ?? ''"
                  @change="changeCnLanePet(lane.identity.characterId, $event.target.value)"
                >
                  <option value="">{{ lane.identity.kiboId ? '不出战' : '选择奇波' }}</option>
                  <template v-if="lane.actorId">
                    <option v-for="pet in cnPlanningPets" :key="pet.id" :value="pet.id">{{ pet.name }}</option>
                  </template>
                </select>
              </span>
            </template>
            <template #review-controls>
              <CnTimelineLayersMenu
                v-if="cnCompactWorkbench"
                v-model:layers="cnOverlayLayers"
                v-model:density="cnTrackDensity"
              />
              <button v-if="isPublicCnPlanning" class="cn-review-control" type="button" data-testid="cn-timeline-review-toggle"
                :aria-pressed="Boolean(cnVisibleTimelineReview)"
                :disabled="!cnVisibleTimelineReview && (cnRecoveredReplay ? !cnRecoveredReview :
                  !cnPlanningCalculationSupport.supported || cnCalculationRunning || cnAppendQueue.length > 0 || cnNormalChainRunning || cnHandoffVerifyRunning)"
                @click="toggleCnTimelineReview">
                {{ cnVisibleTimelineReview ? '收起复盘' : cnReviewEnabled ? '刷新复盘' : '轴上复盘' }}
              </button>
              <details v-if="cnCompactWorkbench && cnVisibleTimelineReview" class="cn-review-layer-menu">
                <summary class="cn-tool-button" data-testid="cn-review-layers-toggle">显示</summary>
                <div class="cn-review-layer-options">
                  <label v-for="layer in cnRecoveredReplay ? cnCapturedLayerOptions : cnTimelineLayerOptions" :key="layer.id">
                    <input v-model="(cnRecoveredReplay ? cnCapturedLayers : cnTimelineReviewLayers)[layer.id]" type="checkbox" :data-testid="`cn-review-layer-${layer.id}`" />{{ layer.label }}
                  </label>
                  <details v-if="cnVisibleTimelineReview.cooldownUnavailable.length">
                    <summary>{{ cnVisibleTimelineReview.cooldownUnavailable.length }} 项冷却待确认</summary>
                    <ul><li v-for="row in cnVisibleTimelineReview.cooldownUnavailable" :key="row.actorId + ':' + row.skillId">技能 {{ row.skillId }} · {{ row.reason }}</li></ul>
                  </details>
                </div>
              </details>
            </template>
            <template #review-detail>
              <div v-if="!cnRecoveredReplay && cnReviewEnabled && isPublicCnPlanning && !cnVisibleTimelineReview"
                class="cn-review-status" data-testid="cn-timeline-review-status" role="status">
                {{ cnCalculationRunning ? '正在计算轴上复盘…' : '当前轴待复盘' }}
                <button type="button" class="cn-review-control" @click="closeCnTimelineReview">收起</button>
              </div>
            </template>
          </TimelineGridPreview>
          <CnLibraryDragGhost
            v-if="cnCompactWorkbench"
            :active="Boolean(cnLibraryDragGhost.active)"
            :client-x="cnLibraryDragGhost.clientX"
            :client-y="cnLibraryDragGhost.clientY"
            :label="cnLibraryDragGhost.label"
            :owner-name="cnLibraryDragGhost.ownerName"
            :estimated-duration-ms="cnLibraryDragGhost.estimatedDurationMs"
            :slot-color-var="cnLibraryDragGhost.slotColorVar"
            :in-timeline="cnLibraryDragGhost.inTimeline"
            :start-ms="cnLibraryDragGhost.startMs"
            :target-lane-label="cnLibraryDragGhost.targetLaneLabel"
            :is-switch="cnLibraryDragGhost.isSwitch"
            :theme="cnWorkbenchTheme"
            :form-badge="cnLibraryDragGhost.formBadge"
            :form-badge-tone="cnLibraryDragGhost.formBadgeTone"
            :handoff-state="cnLibraryDragGhost.handoffState"
          />
          <div v-if="cnCompactWorkbench && (cnActiveConflict || cnUnlocatedIssue)" class="cn-axis-issues" data-testid="cn-axis-issues">
            <div v-if="cnActiveConflict" class="cn-axis-conflict">
              <button type="button" class="cn-tool-button cn-conflict-command" data-testid="cn-locate-conflict"
                aria-describedby="cn-conflict-detail" @click="locateNextCnConflict">
                {{ cnConflictActions.length > 1 && cnSelectedConflictIndex >= 0 ? '下一处冲突' : '定位冲突' }}
                <span v-if="cnConflictActions.length > 1">{{ Math.max(cnSelectedConflictIndex + 1, 1) }}/{{ cnConflictActions.length }}</span>
              </button>
              <span id="cn-conflict-detail" role="status">
                <strong>{{ cnConflictLocation }}</strong> {{ cnActiveConflict.timingWarningReason }}
              </span>
            </div>
            <p v-if="cnUnlocatedIssue" role="status">{{ cnUnlocatedIssue }}</p>
          </div>
          <div class="cn-axis-footer">
            <div v-if="cnRecoveredReplay" class="cn-review-status cn-captured-axis-footer-status" data-testid="cn-captured-axis-status">
              <span>实战轴 · {{ cnRecoveredReplay.editableCastCount }} 次可编辑施放 · {{ cnRecoveredReplay.switchCount }} 次切人 ·
                {{ cnRecoveredReplay.pauseWindows.length }} 段副本停表</span>
              <span v-if="!cnRecoveredLog"> · 原始事件尚未载入</span>
            </div>
            <p class="cn-timeline-status" data-testid="cn-timeline-status" :data-status="cnTimelineStatus" :data-cn-tooltip="cnTimelineStatusText || undefined" aria-live="polite">
              {{ cnCompactWorkbench ? cnTimelineStatusLabel : cnTimelineStatusText }}
            </p>
            <span
              v-if="cnCompactWorkbench && (cnActionCountSummary.userActionCount > 0 || cnActionCountSummary.autoKiboProjectionCount > 0)"
              class="cn-action-counts"
              data-testid="cn-action-counts"
              :data-user-action-count="cnActionCountSummary.userActionCount"
              :data-kibo-auto-count="cnActionCountSummary.autoKiboProjectionCount"
            >
              {{ cnActionCountSummary.footerText }}
            </span>
            <p v-if="cnCompactWorkbench && cnTeamSlotNotice" class="cn-team-notice" role="status">{{ cnTeamSlotNotice }}</p>
            <div
              v-if="cnCompactWorkbench && cnPlanningActionNotice"
              class="cn-planning-action-notice"
              data-testid="cn-planning-action-notice"
              role="status"
              aria-live="polite"
              :data-cn-tooltip="cnPlanningActionNotice"
            >
              <span class="cn-planning-action-notice-text">{{ cnPlanningActionNotice }}</span>
              <button
                type="button"
                class="cn-planning-action-notice-close"
                data-testid="cn-planning-action-notice-close"
                aria-label="关闭操作提示"
                @click="clearCnPlanningActionNotice"
              >×</button>
            </div>
            <div v-if="cnAppendQueue.length || cnNormalChainRunning || cnHandoffVerifyRunning" class="cn-append-status" data-testid="cn-append-queue" aria-live="polite">
              {{ cnNormalChainRunning ? '正在生成普攻连段' : cnHandoffVerifyRunning ? '正在核验最佳衔接' : `待追加 ${cnAppendQueue.length} 项` }}
              <button type="button" class="cn-tool-button" aria-label="取消剩余追加" @click="cancelCnPlanningAppends">取消</button>
            </div>
            <template v-if="cnSelectedPlanningAction">
              <span v-if="cnCompactWorkbench" class="cn-selected-label" :data-cn-tooltip="cnSelectedPlanningLabel || undefined">{{ cnSelectedPlanningLabel }}</span>
              <button v-if="cnSelectedCapturedReviewId" class="cn-tool-button" type="button" data-testid="cn-captured-action-details"
                @click="selectCnTimelineReview({ ids: [cnSelectedCapturedReviewId] })">原始回执</button>
              <label class="cn-planning-time-edit">
                <span>{{ cnCompactWorkbench ? (cnTimeEditActions.length > 1 ? '整组起点 (ms)' : '起点 (ms)') : '当前动作开始时间（ms）' }}</span>
                <input type="number" min="0" :step="CN_PLANNING_INPUT_STEP_MS" data-testid="cn-planning-start-ms"
                  :disabled="cnAppendQueue.length > 0 || cnNormalChainRunning || cnHandoffVerifyRunning" :value="cnPlanningStartText"
                  @input="cnPlanningStartText = $event.target.value" @change="setCnPlanningActionStart($event.target.value)" />
              </label>
              <div
                v-if="cnSelectedChargingAction && cnSelectedChargeTierPresets.length"
                class="cn-charge-tier-group"
                role="group"
                aria-label="蓄力档位快捷切换"
                data-testid="cn-planning-charge-presets"
              >
                <button
                  v-for="preset in cnSelectedChargeTierPresets"
                  :key="preset.key"
                  type="button"
                  class="cn-charge-tier-chip"
                  :class="{ 'is-active': (preset.chargeDurationMs ?? null) === (cnSelectedChargingAction.chargeDurationMs ?? null) }"
                  :aria-pressed="(preset.chargeDurationMs ?? null) === (cnSelectedChargingAction.chargeDurationMs ?? null) ? 'true' : 'false'"
                  :disabled="cnAppendQueue.length > 0 || cnNormalChainRunning || cnHandoffVerifyRunning"
                  :data-preset-key="preset.key"
                  :data-charge-ms="preset.chargeDurationMs ?? 'auto'"
                  :data-cn-tooltip="`${preset.label} · ${preset.description}`"
                  data-testid="cn-charge-tier-chip"
                  @click="setCnPlanningChargeDuration(preset.chargeDurationMs == null ? '' : String(preset.chargeDurationMs))"
                >
                  {{ preset.label }}
                </button>
              </div>
              <label v-if="cnSelectedChargingAction" class="cn-planning-time-edit">
                <span>蓄力 (ms)</span>
                <input type="number" min="0" step="20" data-testid="cn-planning-charge-ms" placeholder="自动"
                  data-cn-tooltip="留空按来源自动释放或持续" :disabled="cnAppendQueue.length > 0 || cnNormalChainRunning || cnHandoffVerifyRunning"
                  :value="cnPlanningChargeText" @input="cnPlanningChargeText = $event.target.value" @change="setCnPlanningChargeDuration($event.target.value)" />
              </label>
              <button v-if="cnCompactWorkbench" class="cn-tool-button cn-selection-command" type="button"
                :disabled="cnAppendQueue.length > 0 || cnNormalChainRunning || cnHandoffVerifyRunning"
                aria-label="重复所选动作" data-cn-tooltip="将所选动作重复到轴尾 (Ctrl+D / ⌘D)" aria-keyshortcuts="Control+D Meta+D"
                @click="duplicateCnPlanningActions(selectedActionIds)"><CopyDocument class="button-icon" /></button>
              <button v-if="cnCompactWorkbench" class="cn-tool-button cn-selection-command cn-delete-command" type="button"
                aria-label="删除所选动作" data-cn-tooltip="删除所选动作" @click="deleteSelectedActions"><Delete class="button-icon" /></button>
            </template>
          </div>
          <details v-if="!cnCompactWorkbench" class="cn-source-info"><summary>来源与计算范围</summary>
          <p>动作块显示同一核心的主技能占轴；短动作使用带文字的输入标记，不扩大实际持续区间。独立尾段在报告中单独结算。撤销记录仅限当前会话。</p>
          <p>来源 {{ cnPlanning.source?.sourceSnapshotId || '缺失' }} · dataBuild {{ cnPlanning.source?.dataBuild || '缺失' }} · mechanicsBuild {{ cnPlanning.source?.mechanicsBuild || '缺失' }} · default_package {{ cnPlanning.source?.packageBuilds?.default_package || '缺失' }}；Unity 媒体一致性未建立。</p>
          <p v-if="cnPlanningSource.catalog?.sourceDataReuse" data-testid="cn-source-content-reuse">当前清单 {{ cnPlanning.source.dataBuild }}；四个核心容器与 {{ cnPlanningSource.catalog.sourceDataReuse.baselineDataBuild }} 逐字节一致，复用其内容解析。业务脚本与其他资源不在此一致性声明内。</p>
          <p v-if="cnPlanningSource.historical">已存旧版本规划：保留原来源；新建空方案可选择最新目录。</p>
          </details>
        </div>

        <section
          v-if="cnCompactWorkbench && cnMobileTab === 'team'"
          class="cn-mobile-team-pane"
          aria-label="队伍配置"
          data-testid="cn-mobile-team-pane"
        >
          <div class="cn-mobile-team-header">
            <CnPlanningTeamSlots
              :slots="teamSlots"
              :heroes="cnAvailableHeroes"
              @change-slot="setCnPlanningTeamSlot"
            />
            <div class="cn-mobile-team-quick-actions">
              <button type="button" class="cn-tool-button" @click="toggleCnInspector('target')">
                敌人：{{ cnTargetName }}
              </button>
              <button v-if="cnPlanningActors.length > 1" type="button" class="cn-tool-button" @click="toggleCnInspector('switch')">
                切人与初始前台
              </button>
              <CnBossReleasePanel v-if="IS_CN_BOSS_RELEASE" compact @load-example="loadCnBossExample">
                <p class="cn-source-info">来源 {{ cnPlanning.source?.sourceSnapshotId }} · 数据 {{ cnPlanning.source?.dataBuild }} · 机制 {{ cnPlanning.source?.mechanicsBuild }}</p>
              </CnBossReleasePanel>
            </div>
          </div>
          <CnPlanningCharacterCard
            v-if="cnPlanningActiveHero && !cnInspectorMode && !cnDirectLoadoutModal.open"
            :hero="cnPlanningActiveHero"
            :theme="cnWorkbenchTheme"
            :cultivation-locked="Boolean(cnRecoveredReplay || cnPlanningReferenceBaseline.capturedOpeningPanel)"
            :team-actors="cnPlanningActors"
            :baseline="cnPlanningReferenceBaseline"
            :support="cnPlanningCalculationSupport"
            :public-source="isPublicCnPlanning"
            :source-snapshot-id="cnPlanning.source?.sourceSnapshotId"
            :loadout-catalog="cnPlanningLoadoutCatalog"
            :loadout-error="cnPlanningLoadoutError"
            :pets="cnPlanningPets"
            :pet-selection="cnPlanningPetSelection"
            :active-pet="cnPlanningActivePet"
            :initial-tab="cnCharacterCardTab"
            :focus-equip-slot-id="cnFocusEquipSlotId"
            :focus-equip-nonce="cnFocusEquipNonce"
            @close="cnMobileTab = 'timeline'"
            @select-actor="selectCnPlanningActor"
            @update-baseline="updateCnPlanningReferenceBaseline"
            @load-catalog="loadCnPlanningLoadoutCatalog"
            @update-pet="updateCnPlanningPet($event.key, $event.value)"
          />
        </section>

        <div v-if="cnCompactWorkbench" class="cn-right-analysis-column" data-testid="cn-right-analysis-column">
          <CnRightAnalysisPanel
            :report="cnSettledDisplayReport"
            :report-revision="cnSettledDisplayReportRevision"
            :edit-overlay="cnActiveEditOverlay"
            :partial="Boolean(cnActiveEditOverlay)"
            :formal-locked="cnFormalEntryLocked"
            :hit-upgrading="cnHitUpgradeLoading"
            :auto-calc="cnAutoCalc"
            :action-diagnostics-by-id="cnActionDiagnosticsById"
            :theme="cnWorkbenchTheme"
            :selected-action-id="selectedActionId || null"
            :focus-item="cnFocusItem"
            :playhead-ms="cnPlayheadMs"
            :crit-mode="cnCritMode"
            :loading="cnCalculationRunning || cnFullReportRefreshing"
            :stale="cnShowingStaleReport"
            :actors="cnPlanningActors"
            :actions="cnPlanningActions"
            :first-lethal="cnTimelineFirstLethal"
            :clock-basis="cnClockBasis"
            :readonly="Boolean(cnRecoveredReplay)"
            :charge-edit-disabled="cnAppendQueue.length > 0 || cnNormalChainRunning || cnHandoffVerifyRunning"
            :baseline="cnPlanningExecutionBaseline"
            :baselines-by-character="cnPlanningBaselinesByCharacter"
            @open-report="openCnCombatReportWithLens"
            @open-graph="openCnHitOriginGraph"
            @locate-source="handleCnHitOriginLocateSource"
            @select-action="locateCnPlanningAction"
            @focus-diagnostic="focusCnEditDiagnostic"
            @update:focus-item="cnFocusItem = $event"
            @clear-focus="clearCnAnalysisFocus"
            @update-action-charge="handleCnUpdateActionCharge"
          />
          <CnReportResourceCurves
            v-if="cnSettledDisplayReport?.resourceCurves || cnVisualEditOverlay?.resourceCurves"
            class="cn-mobile-only-curves"
            :resource-curves="cnVisualEditOverlay?.resourceCurves ?? cnSettledDisplayReport.resourceCurves"
            :theme="cnWorkbenchTheme"
            :playhead-ms="cnPlayheadMs"
            :actors="cnPlanningActors"
          />
        </div>

        <aside v-if="!cnCompactWorkbench || cnInspectorMode" class="panel cn-configuration"
          :class="{ 'cn-drawer-card-mode': cnCompactWorkbench && (cnInspectorMode === 'build' || cnInspectorMode === 'pet') }"
          aria-label="轴旁检查器"
          data-testid="cn-workbench-inspector" @keydown.esc.stop.prevent="closeCnInspector">
          <CnPlanningCharacterCard
            v-if="cnCompactWorkbench && (cnInspectorMode === 'build' || cnInspectorMode === 'pet') && cnPlanningActiveHero && !cnDirectLoadoutModal.open"
            :hero="cnPlanningActiveHero"
            :theme="cnWorkbenchTheme"
            :cultivation-locked="Boolean(cnRecoveredReplay || cnPlanningReferenceBaseline.capturedOpeningPanel)"
            :team-actors="cnPlanningActors"
            :baseline="cnPlanningReferenceBaseline"
            :support="cnPlanningCalculationSupport"
            :public-source="isPublicCnPlanning"
            :source-snapshot-id="cnPlanning.source?.sourceSnapshotId"
            :loadout-catalog="cnPlanningLoadoutCatalog"
            :loadout-error="cnPlanningLoadoutError"
            :pets="cnPlanningPets"
            :pet-selection="cnPlanningPetSelection"
            :active-pet="cnPlanningActivePet"
            :initial-tab="cnInspectorMode === 'pet' ? 'pet' : cnCharacterCardTab"
            :focus-equip-slot-id="cnFocusEquipSlotId"
            :focus-equip-nonce="cnFocusEquipNonce"
            @close="closeCnInspector"
            @select-actor="selectCnPlanningActor"
            @update-baseline="updateCnPlanningReferenceBaseline"
            @load-catalog="loadCnPlanningLoadoutCatalog"
            @update-pet="updateCnPlanningPet($event.key, $event.value)"
          />
          <template v-else>
            <header v-if="cnCompactWorkbench && cnInspectorMode !== 'review'" class="cn-inspector-header">
              <strong>{{ cnInspectorHeading }}</strong>
              <button ref="cnInspectorCloseButton" class="cn-tool-button" type="button" aria-label="关闭检查器"
                data-cn-tooltip="关闭检查器" data-testid="cn-workbench-close-inspector" @click="closeCnInspector"><Close class="button-icon" /></button>
            </header>
            <h2 v-if="!cnCompactWorkbench">角色、装备与目标</h2>
            <div v-if="cnCompactWorkbench && cnInspectorMode !== 'review'" class="cn-inspector-tabs" role="group" aria-label="战斗设置">
              <button v-for="panel in cnInspectorPanels" :key="panel.id" class="cn-tool-button" type="button"
                :data-testid="`cn-inspector-tab-${panel.id}`" :aria-pressed="cnInspectorMode === panel.id"
                :disabled="panel.requiresActor && !cnPlanningActiveHero" @click="cnInspectorMode = panel.id">{{ panel.label }}</button>
            </div>
            <div class="cn-inspector-content">
            <CnPlanningTeamSlots v-if="!cnCompactWorkbench" ref="cnPlanningTeamControls" :slots="teamSlots" :heroes="cnAvailableHeroes"
              @change-slot="setCnPlanningTeamSlot" />
            <div v-if="(!cnCompactWorkbench || cnInspectorMode === 'pet') && IS_CN_BOSS_RELEASE && cnPlanningActiveHero && cnPlanningPets.length" class="cn-team-fields" data-testid="cn-pet-configuration">
            <label>出战奇波
              <select ref="cnPlanningPetSelectElement" data-testid="cn-pet-select" :value="cnPlanningPetSelection?.petId ?? ''" @change="updateCnPlanningPet('petId',$event.target.value)">
                <option value="">不出战</option>
                <option v-for="pet in cnPlanningPets" :key="pet.id" :value="pet.id">{{ pet.name }}</option>
              </select>
            </label>
            <template v-if="cnPlanningActivePet">
              <label>奇波等级
                <input type="number" min="1" :max="cnPlanningActivePet.maxLevel" step="1" data-testid="cn-pet-level"
                  :value="cnPlanningPetSelection.petLevel" @change="updateCnPlanningPet('petLevel',$event.target.value)" />
              </label>
              <label v-if="isPublicCnPlanning">特技等级
                <input type="number" min="1" max="5" step="1" placeholder="按奇波等级" data-testid="cn-pet-signature-level"
                  :value="cnPlanningPetSelection.signatureLevel ?? ''" @change="updateCnPlanningPet('signatureLevel',$event.target.value)" />
              </label>
              <details v-if="isPublicCnPlanning">
                <summary>奇波战斗面板</summary>
                <label v-for="field in CN_PET_COMBAT_PANEL_FIELDS" :key="field.id">{{ field.label }}
                  <input type="number" min="0" step="any" placeholder="使用模板值" :data-testid="`cn-pet-attribute-${field.id}`"
                    :value="cnPlanningPetSelection.combatAttributes?.[field.id] ?? ''"
                    @change="updateCnPlanningPet('combatAttributes',{id:field.id,value:$event.target.value})" />
                </label>
              </details>
              <label>奇波初始能量
                <input type="number" min="0" :max="cnPlanningActivePet.maxSp" step="1" data-testid="cn-pet-initial-sp"
                  :value="cnPlanningPetSelection.initialSp" @change="updateCnPlanningPet('initialSp',$event.target.value)" />
              </label>
            </template>
            </div>
            <CnPlanningSwitchPanel v-if="!cnCompactWorkbench || cnInspectorMode === 'switch'" :plan="cnPlanningSwitchPlan" :external-heroes="cnPlanningSwitchExternalHeroes" :issues="cnPlanningSwitchState.issues" :entry-name="cnPlanningSwitchEntryName"
            :team-actors="cnPlanningActors" :switch-actions="actionDrafts.filter(action=>action.type==='switch')" @update-plan="updateCnPlanningSwitchPlan"
            @add-team-switch="requestCnPlanningSwitch" @update-team-switch="updateCnTeamSwitchAction" @remove-team-switch="deleteAction" />
            <CnPlanningCalculationPanel v-if="!cnCompactWorkbench || cnInspectorMode === 'target' || cnInspectorMode === 'build'"
              :source-snapshot-id="cnPlanning.source?.sourceSnapshotId"
              :section="cnCompactWorkbench ? cnInspectorMode : 'all'" :baseline="cnPlanningReferenceBaseline"
              :support="cnPlanningCalculationSupport" :public-source="isPublicCnPlanning" :running="cnCalculationRunning"
              :cultivation-locked="Boolean(cnRecoveredReplay || cnPlanningReferenceBaseline.capturedOpeningPanel)"
              :loadout-catalog="cnPlanningLoadoutCatalog" :loadout-error="cnPlanningLoadoutError"
              @load-catalog="loadCnPlanningLoadoutCatalog" @update-baseline="updateCnPlanningReferenceBaseline" @calculate="runCnPlanningCalculation" />
            <CnTimelineReviewDetail v-if="cnCompactWorkbench && cnInspectorMode === 'review' && cnTimelineReviewEntries.length"
              :entries="cnTimelineReviewEntries" :actions="cnPlanningActions" @close="closeCnInspector" @locate="locateCnPlanningAction" />
            </div>
          </template>
        </aside>
      </template>
    </section>

    <div
      v-else
      ref="workbenchGrid"
      class="workbench-grid"
      :class="workbenchLayoutClasses"
      :style="workbenchLayoutStyle"
      :data-flow-phase="mainFlowWorkspaceView.phase"
      :data-main-flow-current-region="
        mainFlowWorkspaceView.region.currentRegion
      "
      :data-main-flow-next-target-kind="
        mainFlowWorkspaceView.region.nextTargetKind
      "
      :data-main-flow-next-region="mainFlowWorkspaceView.region.nextRegion"
      :data-main-flow-pending-runtime-state-point-id="
        mainFlowWorkspaceView.region.pendingRuntimeStatePointId
      "
      :data-main-flow-selected-action-id="
        mainFlowWorkspaceView.region.selectedActionId
      "
      :data-main-flow-selected-runtime-state-point-id="
        mainFlowWorkspaceView.region.selectedRuntimeStatePointId
      "
      :data-main-flow-dispatch-sequence="
        mainFlowWorkspaceView.dispatch.sequence
      "
      :data-main-flow-dispatch-status="mainFlowWorkspaceView.dispatch.status"
      :data-main-flow-dispatch-handled="
        mainFlowWorkspaceView.dispatch.handledState
      "
      :data-main-flow-dispatch-has-result="
        mainFlowWorkspaceView.dispatch.hasResultState
      "
      :data-main-flow-dispatch-kind="mainFlowWorkspaceView.dispatch.kind"
      :data-main-flow-dispatch-source="mainFlowWorkspaceView.dispatch.source"
      :data-main-flow-dispatch-handler-key="
        mainFlowWorkspaceView.dispatch.handlerKey
      "
      :data-main-flow-dispatch-reason="mainFlowWorkspaceView.dispatch.reason"
      :data-main-flow-dispatch-action-id="
        mainFlowWorkspaceView.dispatch.actionId
      "
      :data-main-flow-dispatch-state-point-id="
        mainFlowWorkspaceView.dispatch.statePointId
      "
      :data-main-flow-loop-step="mainFlowWorkspaceView.loop.step"
      :data-main-flow-loop-status="mainFlowWorkspaceView.loop.status"
      :data-main-flow-loop-recovery-needed="
        mainFlowWorkspaceView.loop.recoveryNeededState
      "
      :data-main-flow-loop-next-action-kind="
        mainFlowWorkspaceView.loop.nextActionKind
      "
      :data-main-flow-loop-next-target-kind="
        mainFlowWorkspaceView.loop.nextTargetKind
      "
      :data-main-flow-loop-current-region="
        mainFlowWorkspaceView.loop.currentRegion
      "
      :data-main-flow-loop-next-region="mainFlowWorkspaceView.loop.nextRegion"
      :data-runtime-review-selection-status="
        mainFlowWorkspaceView.reviewSelection.status
      "
      :data-runtime-review-selected-action-id="
        mainFlowWorkspaceView.reviewSelection.selectedActionId
      "
      :data-runtime-review-selected-state-point-id="
        mainFlowWorkspaceView.reviewSelection.selectedStatePointId
      "
      :data-runtime-review-pending-state-point-id="
        mainFlowWorkspaceView.reviewSelection.pendingStatePointId
      "
      :data-runtime-review-source="mainFlowWorkspaceView.reviewSelection.source"
      :data-runtime-review-source-kind="
        mainFlowWorkspaceView.reviewSelection.sourceKind
      "
      :data-runtime-review-last-action-kind="
        mainFlowWorkspaceView.reviewSelection.lastActionKind
      "
      :data-runtime-review-last-action-source="
        mainFlowWorkspaceView.reviewSelection.lastActionSource
      "
      data-testid="workbench-main-flow-workspace"
    >
      <ActionLibraryPanel
        :actor="actionLibraryActor"
        :actors="scenario.actors"
        :kibos="actionLibraryKibos"
        :active-actor-character-id="actionLibraryCharacterId"
        :actions="effectiveScenarioActions"
        :main-flow-command-surface="mainFlowCommandSurface"
        :runtime-action-results="runtimeActionResults"
        :action-readiness-timeline="simulationResult.actionReadinessTimeline"
        :dragging-entry-key="cnDraggingLibraryEntryKey"
        :skills="actionLibrarySkills"
        :selected-action-id="selectedActionId"
        :selected-action-ids="selectedActionIds"
        :timeline-fragments="workbenchTimelineFragmentViews"
        :mechanics-revision="runtimeDiagnosticsRevision"
        @select-action="selectAction"
        @open-action-context-menu="openActionContextMenu"
        @delete-selected-actions="deleteSelectedActions"
        @add-skill-action="addSkillAction"
        @add-annotation-action="addAnnotationAction"
        @add-kibo-event-action="addKiboEventAction"
        @add-enemy-event-action="addEnemyEventAction"
        @add-resource-action="addResourceAction"
        @add-switch-action="requestCnPlanningSwitch"
        @add-wait-action="addWaitAction"
        @copy-action="copyAction"
        @copy-action-batch="copyActionBatch"
        @delete-action="deleteAction"
        @delete-action-batch="deleteActionBatch"
        @dispatch-flow-action="dispatchWorkbenchFlowAction"
        @align-action-batch="alignActionBatch"
        @shift-action-batch="shiftActionBatch"
        @update-active-actor="setActionLibraryCharacterId"
        @begin-timeline-entry-drag="beginActionLibraryEntryPointerDrag"
        @pointerdown.capture="consumedLibraryPointerId = null"
        @click.capture="suppressLibraryDragClick"
        @save-timeline-fragment="saveSelectedActionsAsTimelineFragment"
        @insert-timeline-fragment="insertTimelineFragment"
        @duplicate-timeline-fragment="duplicateTimelineFragment"
        @delete-timeline-fragment="deleteTimelineFragment"
        @export-timeline-fragment-library="exportTimelineFragmentLibrary"
        @import-timeline-fragment-library="importTimelineFragmentLibrary"
        @begin-timeline-fragment-drag="beginTimelineFragmentPointerDrag"
      />

      <div
        class="workspace-resizer workspace-resizer-left"
        :class="{
          active: activeWorkbenchLayoutResize === 'left',
        }"
        role="separator"
        aria-label="调整动作库宽度"
        aria-orientation="vertical"
        tabindex="0"
        data-testid="workbench-left-resizer"
        @pointerdown="beginWorkbenchLayoutResize('left', $event)"
        @dblclick="resetWorkbenchLayoutPanel('left')"
        @keydown.stop="handleWorkbenchLayoutResizeKey('left', $event)"
      ></div>

      <div
        class="primary-flow"
        :data-flow-phase="mainFlowWorkspaceView.phase"
        :data-main-flow-current-region="
          mainFlowWorkspaceView.region.currentRegion
        "
        :data-main-flow-next-target-kind="
          mainFlowWorkspaceView.region.nextTargetKind
        "
        :data-main-flow-next-region="mainFlowWorkspaceView.region.nextRegion"
        :data-main-flow-pending-runtime-state-point-id="
          mainFlowWorkspaceView.region.pendingRuntimeStatePointId
        "
        :data-main-flow-selected-runtime-state-point-id="
          mainFlowWorkspaceView.region.selectedRuntimeStatePointId
        "
        data-testid="workbench-primary-flow"
      >
        <TimelineGridPreview
          class="timeline-area"
          :actors="scenario.actors"
          :characters="workbenchSeed.gameData.characters"
          :enemy="scenario.enemy"
          :timeline-topology="project.metadata.timelineTopology"
          :kibos="loadoutOptions.kibos"
          :loadout-detail-catalog="loadoutDetailCatalog"
          :actions="effectiveScenarioActions"
          :timeline-entry-catalog="timelineEntryCatalog"
          :timeline-entry-default-actor-id="actionLibraryActor?.id ?? ''"
          :active-actor-character-id="actionLibraryCharacterId"
          :three-value-curve-framework="
            simulationResult.threeValueCurveFramework
          "
          :runtime-state-curves="simulationResult.runtimeOutputs.stateCurves"
          :tuning-mark-curve-projection="
            simulationResult.tuningMarkCurveProjection
          "
          :verified-combat-runtime="simulationResult.verifiedCombatRuntime"
          :controlled-actor-timeline="
            simulationResult.runtimeOutputs.controlledActorTimeline
          "
          :runtime-state-point-contexts="runtimeStatePointContexts"
          :duration-ms="scenario.time.durationMs"
          :cursor-frame-index="timelineCursorFrameIndex"
          :playback-running="timelinePlaybackRunning"
          :playback-rate="timelinePlaybackRate"
          :playback-range-mode="timelinePlaybackRangeMode"
          :playback-range="timelinePlaybackRange"
          :selected-action-id="selectedActionId"
          :selected-action-ids="selectedActionIds"
          :action-relations="actionRelations"
          :selected-action-relation-id="selectedActionRelationId"
          :action-effect-relation-graph="
            runtimeOutputs.actionEffectRelationGraph
          "
          :selected-action-effect-relation-id="selectedActionEffectRelationId"
          :cycle-boundaries="cycleBoundaries"
          :selected-cycle-boundary-id="selectedCycleBoundaryId"
          :selected-cycle-section="selectedCycleSection"
          :effect-intervals="effectIntervalProjection.timelineIntervals"
          :selected-effect-interval-id="selectedEffectIntervalId"
          :box-selection-mode="boxSelectionMode"
          :flow-model="workbenchFlowModel"
          :action-edit-focus="actionEditFocus"
          :selected-state-curve-point-id="selectedStateCurvePointId"
          :state-curve-focus-mode="stateCurveFocusMode"
          :state-curve-layer-filters="stateCurveLayerFilters"
          :state-curve-track-filters="stateCurveTrackFilters"
          :runtime-focus-source="runtimeFocusSource"
          :timeline-diagnostics="timelineDiagnostics"
          :action-readiness-timeline="simulationResult.actionReadinessTimeline"
        :dragging-entry-key="cnDraggingLibraryEntryKey"
          :main-flow-command-surface="mainFlowCommandSurface"
          :external-timeline-entry-drag="actionLibraryTimelineEntryDrag"
          :action-placement-mode="actionPlacementMode"
          :action-placement-proposal="lastActionPlacementProposal"
          :action-placement-preview="actionPlacementPreview"
          :initial-energy-editing="true"
          @select-action="selectAction"
          @select-identity="selectTimelineIdentity"
          @open-loadout-picker="openLoadoutPicker"
          @select-action-group="selectActionGroup"
          @select-action-relation="selectActionRelation"
          @select-action-effect-relation="selectActionEffectRelation"
          @select-effect-interval="selectEffectInterval"
          @open-action-context-menu="openActionContextMenu"
          @open-action-relation-context-menu="openActionRelationContextMenu"
          @select-cycle-boundary="selectCycleBoundary"
          @update-cycle-boundary="updateCycleBoundary"
          @open-cycle-boundary-context-menu="openCycleBoundaryContextMenu"
          @toggle-box-selection-mode="toggleBoxSelectionMode"
          @create-action-relations="createRelationsForSelectedActions"
          @select-state-curve-point="selectStateCurvePoint"
          @select-timeline-frame="selectTimelineFrame"
          @toggle-timeline-playback="toggleTimelinePlayback"
          @step-timeline-frame="stepTimelinePlaybackFrame"
          @update-playback-rate="updateTimelinePlaybackRate"
          @update-playback-range-mode="updateTimelinePlaybackRangeMode"
          @update-duration="updateTimelineDuration"
          @dispatch-flow-action="dispatchWorkbenchFlowAction"
          @update-state-curve-layer-filter="updateStateCurveLayerFilter"
          @update-state-curve-track-filter="updateStateCurveTrackFilter"
          @update-state-curve-focus-mode="updateStateCurveFocusMode"
          @delete-action="deleteAction"
          @update-action-duration="updateActionDuration"
          @move-selected-actions="moveSelectedActions"
          @update-action-time="updateActionTime"
          @shift-selected-actions="shiftSelectedActions"
          @delete-selected-actions="deleteSelectedActions"
          @insert-timeline-entry="insertTimelineEntry"
          @preview-action-placement="previewActionPlacement"
          @clear-action-placement-preview="clearActionPlacementPreview"
          @update-action-placement-mode="setActionPlacementMode"
          @update-initial-energy="updateTimelineInitialEnergy"
        />

        <WorkbenchCycleSectionPanel
          class="cycle-review-area"
          :projection="cycleSectionProjection"
          :selected-window-id="selectedCycleSectionId || 'full-axis'"
          :can-create-inherited-scenario="canCreateInheritedScenario"
          @select-window="selectContributionWindow"
          @locate-action="locateCycleSectionAction"
          @create-inherited-scenario="createInheritedScenarioFromBoundary"
          @export-report="exportContributionAnalysisReport"
        />
      </div>

      <div class="review-workspace" data-testid="workbench-review-workspace">
        <ScenarioHeader
          :project="project"
          :scenario="simulationResult.scenario"
          :summary="simulationResult.summary"
        />

        <div class="secondary-workspace-tools">
          <WorkbenchFlowPanel
            :selected-action="selectedAction"
            :generation-bundle="simulationResult.threeValueGenerationBundle"
            :runtime-projection="simulationResult.threeValueRuntimeProjection"
            :runtime-outputs="runtimeOutputs"
            :runtime-selected-detail="runtimeSelectedDetail"
            :selected-state-curve-point-id="selectedStateCurvePointId"
            :runtime-overview-active="runtimeOverviewActive"
            :action-edit-result-context="actionEditResultContext"
            :flow-model="workbenchFlowModel"
            :main-flow-command-surface="mainFlowCommandSurface"
            @dispatch-flow-action="dispatchWorkbenchFlowAction"
            @insert-next-action="addDefaultSkillAction"
          />

          <WorkbenchLayoutBar
            :layout="workbenchLayout"
            @set-mode="setWorkbenchLayoutMode"
            @toggle-panel="toggleWorkbenchLayoutSide"
            @reset="resetWorkbenchLayout"
          />
        </div>

        <div
          class="runtime-review-stack"
          :data-main-flow-current-region="
            mainFlowWorkspaceView.region.currentRegion
          "
          :data-main-flow-pending-runtime-state-point-id="
            mainFlowWorkspaceView.region.pendingRuntimeStatePointId
          "
          :data-main-flow-selected-runtime-state-point-id="
            mainFlowWorkspaceView.region.selectedRuntimeStatePointId
          "
          :data-runtime-review-selection-status="
            mainFlowWorkspaceView.reviewSelection.status
          "
          :data-runtime-review-selected-action-id="
            mainFlowWorkspaceView.reviewSelection.selectedActionId
          "
          :data-runtime-review-selected-state-point-id="
            mainFlowWorkspaceView.reviewSelection.selectedStatePointId
          "
          :data-runtime-review-source="
            mainFlowWorkspaceView.reviewSelection.source
          "
          :data-runtime-review-source-kind="
            mainFlowWorkspaceView.reviewSelection.sourceKind
          "
          :data-runtime-review-primary-operation-kind="
            mainFlowWorkspaceView.reviewOperations.primaryOperationKind
          "
          :data-runtime-review-primary-operation-enabled="
            mainFlowWorkspaceView.reviewOperations.primaryOperationEnabledState
          "
          :data-runtime-review-layout="runtimeReviewLayoutMode"
          data-testid="workbench-runtime-review-stack"
        >
          <div
            class="runtime-review-tabs"
            role="tablist"
            aria-label="复盘视图"
            data-testid="workbench-runtime-review-tabs"
          >
            <button
              v-for="tab in runtimeReviewTabs"
              :key="tab.key"
              type="button"
              role="tab"
              :aria-selected="runtimeReviewActiveTab === tab.key"
              :data-active="runtimeReviewActiveTab === tab.key"
              :data-review-tab="tab.key"
              data-testid="workbench-runtime-review-tab"
              @click="setRuntimeReviewTab(tab.key)"
            >
              <component :is="tab.icon" />
              <span>{{ tab.label }}</span>
            </button>
          </div>

          <div
            v-if="runtimeReviewPrimaryOperationView.visible"
            class="runtime-review-primary-bar"
            :data-primary-operation-action-id="
              runtimeReviewPrimaryOperationView.actionId
            "
            :data-primary-operation-kind="
              runtimeReviewPrimaryOperationView.operationKind
            "
            :data-primary-operation-state-point-id="
              runtimeReviewPrimaryOperationView.statePointId
            "
            data-testid="workbench-runtime-review-primary-bar"
          >
            <button
              type="button"
              class="runtime-review-primary-action"
              :data-action-id="runtimeReviewPrimaryOperationView.actionId"
              :data-operation-kind="
                runtimeReviewPrimaryOperationView.operationKind
              "
              :data-state-point-id="
                runtimeReviewPrimaryOperationView.statePointId
              "
              data-testid="workbench-runtime-review-primary-operation"
              :disabled="!runtimeReviewPrimaryOperationView.enabled"
              @click="dispatchRuntimeReviewPrimaryOperation"
            >
              <EditPen
                v-if="runtimeReviewPrimaryOperationView.isFocusAction"
                class="runtime-review-primary-action-icon"
              />
              <TrendCharts
                v-else-if="runtimeReviewPrimaryOperationView.isOpenRuntime"
                class="runtime-review-primary-action-icon"
              />
              <Aim v-else class="runtime-review-primary-action-icon" />
              <span>{{ runtimeReviewPrimaryOperationView.label }}</span>
            </button>
          </div>

          <div
            v-if="runtimeReviewActiveTab === 'resource'"
            class="resource-area"
            :data-runtime-review-role="runtimeReviewResourceRole"
            data-testid="workbench-resource-area"
          >
            <ResourceMonitorPanel
              :resource-timeline="simulationResult.resourceTimeline"
              :duration-ms="scenario.time.durationMs"
              :runtime-projection="runtimeOutputs"
              :selected-state-curve-point-id="selectedStateCurvePointId"
              :runtime-focus-source="runtimeFocusSource"
              :action-edit-result-context="actionEditResultContext"
              :flow-model="workbenchFlowModel"
              :main-flow-command-surface="mainFlowCommandSurface"
              :summary="simulationResult.summary"
              :diagnostics="simulationResult.diagnostics"
              @dispatch-flow-action="dispatchWorkbenchFlowAction"
            />
          </div>

          <EventLogPanel
            v-if="runtimeReviewActiveTab === 'event'"
            class="event-area"
            :data-runtime-review-role="runtimeReviewEventRole"
            :event-log="simulationResult.eventLog"
            :runtime-projection="runtimeOutputs"
            :runtime-selected-detail="runtimeSelectedDetail"
            :selected-state-curve-point-id="selectedStateCurvePointId"
            :cursor-frame-index="timelineCursorFrameIndex"
            :calculator-diagnostic-focus="calculatorDiagnosticFocus"
            :runtime-log-focus="runtimeLogFocus"
            :action-edit-focus="actionEditFocus"
            :action-edit-result-context="actionEditResultContext"
            :flow-model="workbenchFlowModel"
            :main-flow-command-surface="mainFlowCommandSurface"
            @dispatch-flow-action="dispatchWorkbenchFlowAction"
          />

          <div
            v-if="runtimeReviewActiveTab === 'effect'"
            class="effect-area"
            data-testid="workbench-effect-area"
          >
            <EffectTimelinePanel
              :effect-timeline="runtimeOutputs.effectTimeline"
              :runtime-selected-detail="runtimeSelectedDetail"
              :selected-effect-event-id="selectedEffectEventId"
              :selected-effect-interval="selectedEffectInterval"
              :action-effect-relation-graph="
                runtimeOutputs.actionEffectRelationGraph
              "
              :selected-effect-relation="selectedActionEffectRelation"
              @select-effect-event="selectEffectEvent"
              @select-effect-relation="selectActionEffectRelation"
              @edit-source-action="editEffectSourceAction"
            />
          </div>
        </div>
      </div>

      <div
        class="workspace-resizer workspace-resizer-right"
        :class="{
          active: activeWorkbenchLayoutResize === 'right',
        }"
        role="separator"
        aria-label="调整检查区宽度"
        aria-orientation="vertical"
        tabindex="0"
        data-testid="workbench-right-resizer"
        @pointerdown="beginWorkbenchLayoutResize('right', $event)"
        @dblclick="resetWorkbenchLayoutPanel('right')"
        @keydown.stop="handleWorkbenchLayoutResizeKey('right', $event)"
      ></div>

      <div
        v-if="sideInspectorVisible"
        class="side-stack"
        :data-flow-phase="mainFlowWorkspaceView.phase"
        :data-main-flow-inspector-mode="mainFlowWorkspaceView.inspector.mode"
        :data-inspector-selection-key="sideInspectorSelectionKey"
        :data-active-inspector-panel="effectiveSideInspectorPanel"
        data-testid="workbench-side-inspector"
        @pointerdown.stop
        @click.stop
      >
        <header class="side-stack-header">
          <div>
            <span>检查器</span>
            <strong>{{ sideInspectorTitle }}</strong>
          </div>
          <button
            type="button"
            data-cn-tooltip="收起检查器"
            aria-label="收起检查器"
            data-testid="workbench-close-side-inspector"
            @click.stop="dismissSideInspector"
          >
            <Close />
          </button>
          <nav
            class="side-stack-tabs"
            role="tablist"
            aria-label="检查器视图"
            data-testid="workbench-side-inspector-tabs"
          >
            <button
              v-for="panel in sideInspectorPanelOptions"
              :key="panel.key"
              type="button"
              role="tab"
              :aria-selected="effectiveSideInspectorPanel === panel.key"
              :data-active="effectiveSideInspectorPanel === panel.key"
              :data-inspector-panel="panel.key"
              data-testid="workbench-side-inspector-tab"
              @click.stop="setSideInspectorPanel(panel.key)"
            >
              {{ panel.label }}
            </button>
          </nav>
        </header>
        <div
          class="side-stack-scroll"
          data-testid="workbench-side-inspector-scroll"
        >
          <div
            v-if="effectiveSideInspectorPanel === 'action-rules'"
            class="side-stack-panel"
            :data-inspector-panel-order="sideInspectorPanelOrders.actionRules"
            data-inspector-panel-key="action-rules"
            data-testid="workbench-side-inspector-panel"
            :style="{ order: sideInspectorPanelOrders.actionRules }"
          >
            <ActionRuleDiagnosticsPanel
              :diagnostics="simulationResult.actionRuleDiagnostics"
              :selected-action-id="selectedActionId"
              @locate-action="locateActionRuleDiagnostic"
              @apply-suggested-start="applyActionRuleSuggestedStart"
            />
          </div>

          <div
            v-if="effectiveSideInspectorPanel === 'configuration'"
            class="side-stack-panel"
            :data-inspector-panel-order="sideInspectorPanelOrders.configuration"
            data-inspector-panel-key="configuration"
            data-testid="workbench-side-inspector-panel"
            :style="{ order: sideInspectorPanelOrders.configuration }"
          >
            <WorkbenchConfigurationLibraryPanel
              :library="configurationLibrary"
              :selection="configurationSelection"
              :actors="scenario.actors"
              :enemy="scenario.enemy"
              :enemy-id="selection.enemyId"
              @command="applyWorkbenchConfigurationCommand"
            />
          </div>

          <div
            v-if="
              effectiveSideInspectorPanel === 'properties' && selectedAction
            "
            class="side-stack-panel"
            :data-inspector-panel-order="sideInspectorPanelOrders.properties"
            data-inspector-panel-key="properties"
            data-testid="workbench-side-inspector-panel"
            :style="{ order: sideInspectorPanelOrders.properties }"
          >
            <PropertiesPanel
              :selection="selection"
              :characters="workbenchSeed.gameData.characters"
              :actors="scenario.actors"
              :skills="workbenchSeed.gameData.skills"
              :enemies="gameData.enemies"
              :selected-action="selectedAction"
              :verified-combat-runtime="simulationResult.verifiedCombatRuntime"
              :duration-ms="scenario.time.durationMs"
              :action-edit-focus="actionEditFocus"
              :action-edit-result-context="actionEditResultContext"
              :flow-model="workbenchFlowModel"
              :main-flow-command-surface="mainFlowCommandSurface"
              @update-selection="updateSelection"
              @update-action="updateAction"
              @dispatch-flow-action="dispatchWorkbenchFlowAction"
            />
          </div>

          <div
            v-if="effectiveSideInspectorPanel === 'enemy'"
            class="side-stack-panel"
            :data-inspector-panel-order="sideInspectorPanelOrders.enemy"
            data-inspector-panel-key="enemy"
            data-testid="workbench-side-inspector-panel"
            :style="{ order: sideInspectorPanelOrders.enemy }"
          >
            <EnemyPanel
              :enemy="scenario.enemy"
              :enemy-config="enemyConfig"
              :enemies="gameData.enemies"
              :enemy-id="selection.enemyId"
              @select-enemy="updateSelection({ enemyId: $event })"
              @update-enemy-config="updateEnemyConfig"
            />
          </div>

          <div
            v-if="effectiveSideInspectorPanel === 'team-loadout'"
            class="side-stack-panel"
            :data-inspector-panel-order="sideInspectorPanelOrders.teamLoadout"
            data-inspector-panel-key="team-loadout"
            data-testid="workbench-side-inspector-panel"
            :style="{ order: sideInspectorPanelOrders.teamLoadout }"
          >
            <TeamLoadoutPanel
              :actors="scenario.actors"
              :team-slots="teamSlots"
              :focused-character-id="
                selectedTimelineIdentity?.kind === 'actor'
                  ? selectedTimelineIdentity.characterId
                  : null
              "
              :controlled-actor-character-id="controlledActorCharacterId"
              :loadout-detail-catalog="loadoutDetailCatalog"
              @update-actor-config="updateActorConfig"
              @update-initial-controlled-actor="updateInitialControlledActor"
            />
          </div>

          <div
            v-if="effectiveSideInspectorPanel === 'canonical-trace'"
            class="side-stack-panel"
            data-inspector-panel-key="canonical-trace"
            data-testid="workbench-side-inspector-panel"
          >
            <CanonicalTraceInspectorPanel
              :trace-index="canonicalTraceIndex"
              :selected-action-id="selectedActionId"
              @locate-fact="locateCanonicalTraceFact"
              @update-hit-override="updateCanonicalTraceHitOverride"
            />
          </div>

          <div
            v-if="effectiveSideInspectorPanel === 'runtime-detail'"
            class="side-stack-panel"
            :data-inspector-panel-order="sideInspectorPanelOrders.runtimeDetail"
            data-inspector-panel-key="runtime-detail"
            data-testid="workbench-side-inspector-panel"
            :style="{ order: sideInspectorPanelOrders.runtimeDetail }"
          >
            <RuntimeSelectedDetailPanel
              :detail="runtimeSelectedDetail"
              :action-readiness="runtimeSelectedActionReadiness"
              :action-edit-focus="actionEditFocus"
              :action-edit-result-context="actionEditResultContext"
              :flow-model="workbenchFlowModel"
              :main-flow-command-surface="mainFlowCommandSurface"
              @dispatch-flow-action="dispatchWorkbenchFlowAction"
            />
          </div>

          <div
            v-if="effectiveSideInspectorPanel === 'analysis'"
            class="side-stack-panel"
            :data-inspector-panel-order="sideInspectorPanelOrders.analysis"
            data-inspector-panel-key="analysis"
            data-testid="workbench-side-inspector-panel"
            :style="{ order: sideInspectorPanelOrders.analysis }"
          >
            <AnalysisPanel
              :summary="simulationResult.summary"
              :diagnostics="simulationResult.diagnostics"
              :action-result-timeline="simulationResult.actionResultTimeline"
              :runtime-projection="runtimeOutputs"
              :runtime-selected-detail="runtimeSelectedDetail"
              :candidate-value-series="simulationResult.candidateValueSeries"
              :draft-status="draftStatus"
              :action-edit-source="actionEditSource"
              :action-edit-result-context="actionEditResultContext"
              :flow-model="workbenchFlowModel"
              :three-value-curve-framework="
                simulationResult.threeValueCurveFramework
              "
              :selected-action-id="selectedActionId"
              :selected-state-curve-point-id="selectedStateCurvePointId"
              :state-curve-focus-mode="stateCurveFocusMode"
              :state-curve-layer-filters="stateCurveLayerFilters"
              :state-curve-track-filters="stateCurveTrackFilters"
              :calculator-diagnostic-scope="calculatorDiagnosticScope"
              :insertion-diagnostics="insertionDiagnostics"
              :timeline-diagnostics="timelineDiagnostics"
              :main-flow-command-surface="mainFlowCommandSurface"
              @select-state-curve-point="selectStateCurvePoint"
              @update-state-curve-focus-mode="updateStateCurveFocusMode"
              @update-state-curve-layer-filter="updateStateCurveLayerFilter"
              @update-state-curve-track-filter="updateStateCurveTrackFilter"
              @focus-three-value-calculator-scope="
                focusThreeValueCalculatorScope
              "
              @dispatch-flow-action="dispatchWorkbenchFlowAction"
            />
          </div>
        </div>
      </div>
    </div>

    <CnMobileNav
      v-if="cnCompactWorkbench"
      v-model="cnMobileTab"
      @open-lab="openCnBattleLab"
    />

    <WorkbenchProjectDropOverlay @files="receiveDroppedWorkbenchProjectFiles" />

    <section
      v-if="pngExporting"
      ref="pngExportSurface"
      class="png-export-surface"
      aria-hidden="true"
      data-testid="workbench-png-export-surface"
    >
      <header class="png-export-header">
        <div>
          <span>蓝色星原排轴</span>
          <h2>{{ project.name }}</h2>
        </div>
        <dl>
          <div>
            <dt>时长</dt>
            <dd>{{ scenario.time.durationMs / 1000 }}s</dd>
          </div>
          <div>
            <dt>动作</dt>
            <dd>
              {{ isCnPlanning ? cnActionCountSummary.exportText : `${simulationResult.scenario.executedActionCount}/${simulationResult.scenario.actionCount}` }}
            </dd>
          </div>
          <div>
            <dt>敌人</dt>
            <dd>{{ scenario.enemy.name }}</dd>
          </div>
          <div>
            <dt>导出</dt>
            <dd>{{ pngExportedAt.slice(0, 10) }}</dd>
          </div>
        </dl>
      </header>
      <p v-if="isCnPlanning">来源规划 · {{ cnPlanning.source.sourceSnapshotId }} · 参考计算结果见战报。</p>
      <TimelineGridPreview
        v-if="isCnPlanning"
        class="png-export-timeline"
        export-mode planning-mode :actors="cnPlanningActors" :characters="[]"
        :actions="cnPlanningActions" :duration-ms="timelineDurationMs"
        :selected-action-id="selectedActionId" :selected-action-ids="selectedActionIds"
      />
      <TimelineGridPreview
        v-else
        class="png-export-timeline"
        export-mode
        :actors="scenario.actors"
        :characters="workbenchSeed.gameData.characters"
        :enemy="scenario.enemy"
        :timeline-topology="project.metadata.timelineTopology"
        :kibos="loadoutOptions.kibos"
        :actions="effectiveScenarioActions"
        :three-value-curve-framework="simulationResult.threeValueCurveFramework"
        :runtime-state-curves="simulationResult.runtimeOutputs.stateCurves"
        :tuning-mark-curve-projection="
          simulationResult.tuningMarkCurveProjection
        "
        :verified-combat-runtime="simulationResult.verifiedCombatRuntime"
        :controlled-actor-timeline="
          simulationResult.runtimeOutputs.controlledActorTimeline
        "
        :duration-ms="scenario.time.durationMs"
        :selected-action-id="selectedActionId"
        :selected-action-ids="selectedActionIds"
        :action-relations="actionRelations"
        :action-effect-relation-graph="runtimeOutputs.actionEffectRelationGraph"
        :cycle-boundaries="cycleBoundaries"
        :effect-intervals="effectIntervalProjection.timelineIntervals"
        :timeline-diagnostics="timelineDiagnostics"
        :action-readiness-timeline="simulationResult.actionReadinessTimeline"
        :dragging-entry-key="cnDraggingLibraryEntryKey"
      />
    </section>
    <CnWorkbenchTooltip :theme="cnWorkbenchTheme" />
  </main>
</template>

<script>
export function projectCnDefaultTimelineHits({ report, actors = [], actions = [], pets = [], reportRevision = null } = {}) {
  if (!report) return [];
  const allSnapshots = Array.isArray(report.snapshots) ? report.snapshots : [];
  const hpSnapshotEntries = [];
  for (let i = 0; i < allSnapshots.length; i++) {
    const s = allSnapshots[i];
    if (s?.trackKey === 'enemyHpDamage') hpSnapshotEntries.push({ snapshot: s, snapshotIndex: i });
  }
  const hpSnapshots = hpSnapshotEntries.map(e => e.snapshot);
  const hpDeltas = (report.deltas ?? []).filter(
    d => d?.trackKey === 'enemyHpDamage' && Number(d?.delta) > 0,
  );
  const attrHits = (report.damageAttribution?.hits ?? []).filter(h => Number(h?.final) > 0);
  const hitMarkers = Array.isArray(report.hitMarkers) ? report.hitMarkers : [];
  if (!attrHits.length && !hpDeltas.length && !hpSnapshots.length && !hitMarkers.length) return [];

  const snapByHitKey = new Map();
  const snapIndexByHitKey = new Map();
  for (const { snapshot: snap, snapshotIndex } of hpSnapshotEntries) {
    if (snap?.hitKey && !snapByHitKey.has(snap.hitKey)) {
      snapByHitKey.set(snap.hitKey, snap);
      snapIndexByHitKey.set(snap.hitKey, snapshotIndex);
    }
  }
  const deltaByHitKey = new Map();
  for (const delta of hpDeltas) {
    if (delta?.hitKey && !deltaByHitKey.has(delta.hitKey)) deltaByHitKey.set(delta.hitKey, delta);
  }
  const petByInstanceId = new Map(
    (report.nativePets?.instances ?? []).filter(p => p?.instanceId).map(p => [p.instanceId, p]),
  );
  const petById = new Map(
    (pets ?? []).filter(p => p?.id != null).map(p => [Number(p.id), p]),
  );
  const petCastByActionId = new Map();
  for (const cast of report.nativePets?.casts ?? []) {
    if (cast?.actionId) petCastByActionId.set(cast.actionId, cast);
    if (cast?.castId) petCastByActionId.set(cast.castId, cast);
  }
  const actionById = new Map();
  for (const action of report.actions ?? []) {
    if (action?.id) actionById.set(action.id, action);
  }
  for (const action of actions ?? []) {
    if (action?.id) actionById.set(action.id, action);
  }
  const actorById = new Map((actors ?? []).map(a => [a.id, a]));
  const actorByCharId = new Map(
    (actors ?? []).filter(a => a?.characterId != null).map(a => [Number(a.characterId), a]),
  );
  const reviewDetailByHitKey = new Map();
  for (const detail of Object.values(report.timelineReview?.details ?? {})) {
    if (detail?.hitKey && !reviewDetailByHitKey.has(detail.hitKey)) {
      reviewDetailByHitKey.set(detail.hitKey, detail);
    }
  }
  const reviewHitById = new Map((report.timelineReview?.hits ?? []).map(h => [h.id, h]));

  const normalizeActorId = raw => {
    if (raw == null || raw === '') return '';
    const str = String(raw).trim();
    if (actorById.has(str)) return str;
    const petMatch = /^pet:([^:]+):(\d+)$/.exec(str);
    if (petMatch) {
      if (actorById.has(petMatch[1])) return petMatch[1];
      const numFromPet = /(\d+)$/.exec(petMatch[1]);
      if (numFromPet && actorByCharId.has(Number(numFromPet[1]))) {
        return actorByCharId.get(Number(numFromPet[1])).id;
      }
    }
    const numMatch = /^(?:actor-|hero:|hero-)?(\d+)$/.exec(str);
    if (numMatch && actorByCharId.has(Number(numMatch[1]))) {
      return actorByCharId.get(Number(numMatch[1])).id;
    }
    return str;
  };

  const rawRows = [];
  const seenKeys = new Set();
  const pushRow = ({ hitKey, timeMs, damage, critical, actionId, sourceActorId = null, snap, delta }) => {
    const resolvedDamage = Number(damage);
    if (!Number.isFinite(resolvedDamage) || resolvedDamage <= 0) return;
    const resolvedTimeMs = Number(timeMs);
    if (!Number.isFinite(resolvedTimeMs) || resolvedTimeMs < 0) return;
    const key = hitKey || `hit:${resolvedTimeMs}:${actionId ?? 'auto'}:${rawRows.length}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    const reviewDetail = reviewDetailByHitKey.get(key) ?? null;
    const reviewId = reviewDetail?.id ?? `hit:${resolvedTimeMs}:${key}`;
    const reviewHit = reviewHitById.get(reviewId) ?? null;
    const resolvedActionId = actionId ?? snap?.actionId ?? delta?.actionId ?? reviewDetail?.sourceActionId ?? null;
    const action = resolvedActionId != null ? actionById.get(resolvedActionId) ?? null : null;
    const skillId = snap?.skillId ?? delta?.skillId ?? action?.skillId ?? reviewDetail?.sourceSkillId ?? null;

    const petCast = resolvedActionId != null ? petCastByActionId.get(resolvedActionId) ?? null : null;
    const petInstId = snap?.sourceIdentity?.nativePetInstanceId ??
      delta?.sourceIdentity?.nativePetInstanceId ??
      petCast?.nativePetInstanceId ??
      null;
    const petFromInst = petInstId ? petByInstanceId.get(petInstId) ?? null : null;
    const petIdFromInst = petInstId ? Number(/^pet:[^:]+:(\d+)$/.exec(String(petInstId))?.[1]) : null;
    const petId = petFromInst?.petId ?? action?.petId ?? petCast?.petId ?? (Number.isFinite(petIdFromInst) ? petIdFromInst : null);
    const isKibo = Boolean(
      petFromInst ||
      petInstId ||
      action?.type === 'kiboEvent' ||
      action?.petId != null ||
      reviewHit?.ownerKind === 'kibo',
    );
    const actorId = normalizeActorId(
      petFromInst?.ownerActorId ??
      action?.actorId ??
      snap?.actorId ??
      delta?.actorId ??
      reviewHit?.actorId ??
      sourceActorId ??
      petInstId ??
      '',
    );
    if (!actorId) return;

    const ownerName = isKibo
      ? (petFromInst?.name ?? (petId != null ? petById.get(Number(petId))?.name : null) ?? reviewDetail?.sourceName ?? '奇波')
      : (actorById.get(actorId)?.name ?? reviewDetail?.sourceName ?? '角色');
    const pres = skillId != null ? report.planningAdapter?.actionPresentations?.[skillId] : null;
    const inputName = skillId != null ? report.planningAdapter?.inputSkillNames?.[skillId] : null;
    const hitLabel = resolveCnSpecialHitLabel(snap?.sourceIdentity ?? delta?.sourceIdentity);
    const baseSkillName = action?.name ??
      pres?.standardName ??
      pres?.name ??
      inputName ??
      (skillId != null ? `技能 #${skillId}` : '攻击命中');
    const skillName = formatCnSkillNameWithHitLabel(baseSkillName, hitLabel);

    const resolvedSnapshotIndex = snapIndexByHitKey.has(key) ? snapIndexByHitKey.get(key) : null;
    const resolvedTargetId = snap?.targetId ?? delta?.targetId ?? null;
    const resolvedTargetName =
      reviewDetail?.targetName ??
      report.targetEnemyPreset?.name ??
      (report.timelineReview?.enemy?.id === resolvedTargetId ? report.timelineReview?.enemy?.name : null) ??
      '';
    const selection = {
      ...(reportRevision != null ? { reportRevision } : {}),
      trackKey: 'enemyHpDamage',
      hitKey: key,
      targetId: resolvedTargetId,
      snapshotIndex: resolvedSnapshotIndex,
    };

    rawRows.push({
      hitKey: key,
      reviewId,
      snapshotIndex: resolvedSnapshotIndex,
      targetId: resolvedTargetId,
      targetName: resolvedTargetName,
      selection,
      timeMs: resolvedTimeMs,
      damage: resolvedDamage,
      critical: Boolean(critical),
      isHighDamage: false,
      actionId: resolvedActionId,
      skillId,
      ownerKind: isKibo ? 'kibo' : 'actor',
      actorId,
      ownerName,
      skillName,
      ...(hitLabel ? { hitLabel } : {}),
    });
  };

  for (const h of attrHits) {
    const snap = h.hitKey ? snapByHitKey.get(h.hitKey) ?? null : null;
    const delta = h.hitKey ? deltaByHitKey.get(h.hitKey) ?? null : null;
    pushRow({
      hitKey: h.hitKey,
      timeMs: snap?.timeMs ?? delta?.timeMs ?? h.timeMs ?? 0,
      damage: h.final,
      critical: snap?.critical ?? delta?.critical ?? h.critical,
      actionId: h.actionId ?? snap?.actionId ?? delta?.actionId,
      sourceActorId: h.actorId ?? h.sourceKey ?? null,
      snap,
      delta,
    });
  }
  for (const delta of hpDeltas) {
    const snap = delta.hitKey ? snapByHitKey.get(delta.hitKey) ?? null : null;
    pushRow({
      hitKey: delta.hitKey,
      timeMs: delta.timeMs ?? snap?.timeMs ?? 0,
      damage: delta.delta,
      critical: delta.critical ?? snap?.critical,
      actionId: delta.actionId ?? snap?.actionId,
      snap,
      delta,
    });
  }
  if (!rawRows.length) {
    for (const snap of hpSnapshots) {
      const beforeVal = Number(snap?.before?.hp?.currentValue);
      const afterVal = Number(snap?.after?.hp?.currentValue);
      const snapDamage = Number.isFinite(Number(snap?.delta))
        ? Number(snap.delta)
        : (Number.isFinite(beforeVal) && Number.isFinite(afterVal) ? beforeVal - afterVal : 0);
      pushRow({
        hitKey: snap.hitKey,
        timeMs: snap.timeMs ?? 0,
        damage: snapDamage,
        critical: snap.critical,
        actionId: snap.actionId,
        snap,
        delta: null,
      });
    }
  }
  if (!rawRows.length && hitMarkers.length) {
    const actionOrdinalCounters = new Map();
    const sameTimeCounters = new Map();
    for (let i = 0; i < hitMarkers.length; i++) {
      const marker = hitMarkers[i];
      if (!marker || !Number.isFinite(Number(marker.timeMs))) continue;
      const resolvedTimeMs = Number(marker.timeMs);
      if (resolvedTimeMs < 0) continue;
      const resolvedActionId = marker.actionId ?? null;
      const action = resolvedActionId != null ? actionById.get(resolvedActionId) ?? null : null;
      const skillId = action?.skillId ?? null;
      const petCast = resolvedActionId != null ? petCastByActionId.get(resolvedActionId) ?? null : null;
      const petId = action?.petId ?? petCast?.petId ?? null;
      const isKibo = Boolean(action?.type === 'kiboEvent' || petId != null);
      const actorId = normalizeActorId(action?.actorId ?? marker.actorId ?? '');
      if (!actorId) continue;
      const ownerName = isKibo
        ? ((petId != null ? petById.get(Number(petId))?.name : null) ?? '奇波')
        : (actorById.get(actorId)?.name ?? '角色');
      const hitLabel = typeof marker.hitLabel === 'string' && marker.hitLabel.trim() ? marker.hitLabel.trim() : null;
      const skillName = formatCnSkillNameWithHitLabel(action?.name ?? '攻击命中', hitLabel);
      const key = `edit-fast-hit:${i}:${resolvedActionId ?? 'auto'}:${resolvedTimeMs}`;
      const actionHitOrdinal = resolvedActionId != null
        ? (() => {
            const next = (actionOrdinalCounters.get(resolvedActionId) ?? 0) + 1;
            actionOrdinalCounters.set(resolvedActionId, next);
            return next;
          })()
        : null;
      const sameTimeKey = `${resolvedActionId ?? ''}|${resolvedTimeMs}|${actorId}|${marker.targetId ?? ''}`;
      const sameTimeOrdinal = sameTimeCounters.get(sameTimeKey) ?? 0;
      sameTimeCounters.set(sameTimeKey, sameTimeOrdinal + 1);
      rawRows.push({
        hitKey: key,
        reviewId: `hit:${resolvedTimeMs}:${key}`,
        snapshotIndex: null,
        targetId: marker.targetId ?? null,
        targetName: report.targetEnemyPreset?.name ?? '',
        selection: {
          ...(reportRevision != null ? { reportRevision } : {}),
          trackKey: 'enemyHpDamage',
          hitKey: key,
          targetId: marker.targetId ?? null,
          snapshotIndex: null,
          timeMs: resolvedTimeMs,
          actionId: resolvedActionId,
          actorId,
          actionHitOrdinal,
          markerOrdinal: i,
          sameTimeOrdinal,
          editFastMarker: true,
        },
        timeMs: resolvedTimeMs,
        damage: null,
        critical: false,
        isHighDamage: false,
        actionId: resolvedActionId,
        actionHitOrdinal,
        skillId,
        ownerKind: isKibo ? 'kibo' : 'actor',
        actorId,
        ownerName,
        skillName,
        ...(hitLabel ? { hitLabel } : {}),
        editFastMarker: true,
        markerOrdinal: i,
        sameTimeOrdinal,
      });
    }
  }

  if (rawRows.length >= 3) {
    let maxDmg = 0;
    let minDmg = Infinity;
    for (const row of rawRows) {
      if (row.damage > maxDmg) maxDmg = row.damage;
      if (row.damage < minDmg) minDmg = row.damage;
    }
    if (maxDmg > minDmg * 1.4) {
      const highThreshold = maxDmg * 0.72;
      for (const row of rawRows) {
        if (row.damage >= highThreshold) row.isHighDamage = true;
      }
    }
  }
  return rawRows;
}
</script>

<script setup>
import {
  computed,
  defineAsyncComponent,
  markRaw,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue';
import {
  getVerifiedActionVariantGraph,
  getVerifiedCombatActionMapping,
  getVerifiedDerivedControlContract,
  loadVerifiedCombatMechanicsPackage,
} from '../data/verifiedCombatMechanicsPackage';
import { getWorkbenchLoadoutDetailCatalogSnapshot } from '../data/workbenchLoadoutDetailCatalog';
import {
  EMPTY_CN_TIMELINE_OVERLAYS,
  createCnBaselineResourceCurves,
  createCnBaselineSpecialResourceCurves,
  projectCnSpecialResourceCurves,
} from '../simulation/projection/cnTimelineOverlayProjection';
import {
  getCnHeroSpecialResources,
  normalizeCnInitialSpecialResources,
} from '../domain/cnHeroSpecialResources';
import {
  Aim,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Close,
  Collection,
  CopyDocument,
  DataAnalysis,
  Delete,
  Document,
  Download,
  EditPen,
  FolderOpened,
  Link as LinkIcon,
  Picture,
  Refresh,
  TrendCharts,
  Upload,
  VideoPause,
  VideoPlay,
} from '@element-plus/icons-vue';
import ActionLibraryPanel from '../features/workbench/ActionLibraryPanel.vue';
import AnalysisPanel from '../features/workbench/AnalysisPanel.vue';
import EventLogPanel from '../features/workbench/EventLogPanel.vue';
import PropertiesPanel from '../features/workbench/PropertiesPanel.vue';
import ResourceMonitorPanel from '../features/workbench/ResourceMonitorPanel.vue';
import RuntimeSelectedDetailPanel from '../features/workbench/RuntimeSelectedDetailPanel.vue';
import ScenarioHeader from '../features/workbench/ScenarioHeader.vue';
import TimelineGridPreview from '../features/workbench/TimelineGridPreview.vue';
import WorkbenchActionContextMenu from '../features/workbench/WorkbenchActionContextMenu.vue';
import WorkbenchFlowPanel from '../features/workbench/WorkbenchFlowPanel.vue';
import { createCanonicalTraceViewIndex } from '../features/workbench/canonicalTraceViewIndex';
import { resolveWorkbenchMachineAxisConfigurationProjection } from '../machine-axis/workbenchMachineAxisProjectProjection';
import { createRuntimeSelectedDetail } from '../features/workbench/runtimeSelectedDetail';
import {
  installWorkbenchPerformanceInstrumentation,
  recordWorkbenchPerformanceDuration,
  recordWorkbenchPerformanceOperation,
} from '../features/workbench/workbenchPerformanceInstrumentation';
import {
  createWorkbenchFlowController,
  createWorkbenchFlowPlanHandlers,
} from '../features/workbench/workbenchFlowController';
import { createWorkbenchFlowPlanController } from '../features/workbench/workbenchFlowPlanController';
import {
  createWorkbenchActionMutationRuntimeSyncRequest,
  createWorkbenchFlowRuntime,
} from '../features/workbench/workbenchFlowRuntime';
import {
  createEmptyWorkbenchActionEditFocus,
  createEmptyWorkbenchActionEditSource,
  createWorkbenchActionEditResultContext,
  createWorkbenchActionEditSource,
} from '../features/workbench/workbenchActionEditSource';
import {
  createWorkbenchMainFlowWorkspaceView,
  createWorkbenchFlowModel,
  WORKBENCH_FLOW_ACTION_KINDS,
} from '../features/workbench/workbenchFlowModel';
import {
  createWorkbenchMainFlowActionSurface,
  createWorkbenchMainFlowCommandSurface,
} from '../features/workbench/workbenchMainFlowActions';
import { createRuntimeStatePointContexts } from '../features/workbench/runtimeProjectionPoints';
import { auditWorkbenchAnalysisReportReproducibility } from '../features/workbench/workbenchAnalysisReportReproducibility';
import { applyWorkbenchRuntimeViewPatch } from '../features/workbench/workbenchRuntimeViewState';
import {
  ENEMY_TIMELINE_LANE_ID,
  SYSTEM_TIMELINE_LANE_ID,
  createTimelineDiagnostics,
} from '../features/workbench/timelineDiagnostics';
import {
  DEFAULT_WORKBENCH_KIBO_CONFIG,
  DEFAULT_WORKBENCH_SELECTION,
  createWorkbenchActionDraft,
  createWorkbenchProject,
  getSkillActionCatalog,
  getSkillsForCharacter,
  getWorkbenchGameData,
  getWorkbenchLoadoutOptions,
  getWorkbenchSeed,
  normalizeWorkbenchActorConfigs,
  normalizeWorkbenchActionDrafts,
  normalizeWorkbenchEnemyConfig,
  normalizeWorkbenchSelection,
  normalizeWorkbenchTeamSlots,
} from '../domain/workbenchProjectFactory';
import { ACTION_RELATION_KINDS, ACTION_TYPES } from '../domain/projectSchema';
import {
  createWorkbenchAttackInputChainDrafts,
  migrateLegacyAttackInputActionDrafts,
  reconcileWorkbenchAttackInputIntentGroups,
} from '../domain/workbenchAttackInputChain';
import { resolveVerifiedContextActionStartMs } from '../domain/verifiedActionContextScheduling';
import { resolveVerifiedNormalAttackInputEntry } from '../domain/verifiedNormalAttackInputScheduling';
import { resolveWorkbenchActionScheduling } from '../domain/workbenchActionScheduling';
import { normalizeInitialRuntimeState } from '../domain/initialRuntimeState';
import { normalizeCombatScenario } from '../domain/combatScenario';
import { createActionVariantInputSelection } from '../domain/actionVariantInputSelection';
import {
  canDropCnPlanningEntry,
  createWorkbenchTimelineBatchLaneMovePlan,
  createWorkbenchTimelineEntry,
  isWorkbenchTimelineEntryAllowedInLane,
  WORKBENCH_TIMELINE_LANE_KINDS,
} from '../domain/workbenchTimelineEntry';
import {
  createWorkbenchActionClipboard,
  createWorkbenchActionSelectionRange,
  normalizeWorkbenchActionSelection,
  pasteWorkbenchActionClipboard,
  shiftWorkbenchActionDrafts,
} from '../domain/workbenchActionClipboard';
import {
  createWorkbenchActionPlacementProposal,
  expandWorkbenchPlacementActionIds,
  WORKBENCH_ACTION_PLACEMENT_MODES,
  WORKBENCH_ACTION_PLACEMENT_STATUSES,
} from '../domain/workbenchActionPlacement';
import {
  createNextWorkbenchActionRelationIdFromUsedIds,
  createWorkbenchActionRelationChain,
  normalizeWorkbenchActionRelations,
  removeWorkbenchActionRelationsForActions,
  synchronizeWorkbenchActionRelationGaps,
} from '../domain/workbenchActionRelations';
import {
  addWorkbenchCycleBoundary,
  normalizeWorkbenchCycleBoundaries,
  updateWorkbenchCycleBoundary,
} from '../domain/workbenchCycleBoundaries';
import {
  createWorkbenchTimelineDurationChange,
  normalizeWorkbenchTimelineDuration,
  WORKBENCH_TIMELINE_DURATION_OPTIONS_MS,
} from '../domain/workbenchTimelineDuration';
import {
  applyWorkbenchConfigurationInstanceCommand,
  reconcileWorkbenchConfigurationState,
  updateSelectedWorkbenchConfigurationInstance,
} from '../domain/workbenchConfigurationLibrary';
import {
  createWorkbenchGameDataCompatibilityReport,
  getWorkbenchGameDataCompatibilityReport,
  normalizeWorkbenchGameDataBinding,
} from '../domain/workbenchGameDataCatalog';
import {
  createVerifiedWorkbenchMechanicsProfileSelection,
  normalizeWorkbenchMechanicsProfileSelection,
  VERIFIED_WORKBENCH_MECHANICS_PROFILE_ID,
} from '../domain/workbenchMechanicsProfileSelection';
import {
  createWorkbenchAnalysisReportFileName,
  createWorkbenchContributionAnalysisReport,
  createWorkbenchScenarioComparisonAnalysisReport,
  validateWorkbenchAnalysisReport,
} from '../domain/workbenchAnalysisReport';
import {
  createWorkbenchAnalysisReportPngFileName,
  createWorkbenchAnalysisReportPngMetadata,
  embedWorkbenchAnalysisReportInPng,
} from '../domain/workbenchAnalysisReportPng';
import {
  clearWorkbenchDraft,
  createWorkbenchDraftSnapshot,
  createWorkbenchScenarioDraftSnapshot,
  createWorkbenchProjectFileName,
  createWorkbenchProjectFileSnapshot,
  createWorkbenchProjectShareCode,
  createDefaultWorkbenchDemoDraftState,
  createDefaultWorkbenchDraftState,
  loadWorkbenchDraft,
  normalizeWorkbenchSegmentSplitOptions,
  parseWorkbenchProjectShareCode,
  saveWorkbenchDraft,
  WORKBENCH_PROJECT_SHARE_PARAM,
} from '../domain/workbenchDraftStorage';
import {
  MAX_WORKBENCH_SCENARIOS,
  addWorkbenchScenario,
  addWorkbenchScenarioFromDraft,
  deleteWorkbenchScenario,
  duplicateWorkbenchScenario,
  getActiveWorkbenchScenario,
  renameWorkbenchScenario,
  switchWorkbenchScenario,
  synchronizeActiveWorkbenchScenario,
} from '../domain/workbenchScenarioWorkspace';
import {
  addWorkbenchPreset,
  createWorkbenchDraftFromPreset,
  createWorkbenchPresetSnapshot,
  deleteWorkbenchPreset,
  duplicateWorkbenchPreset,
  loadWorkbenchPresetLibrary,
} from '../domain/workbenchPresetStorage';
import {
  createWorkbenchTimelineFragment,
  evaluateWorkbenchTimelineFragmentCompatibility,
  instantiateWorkbenchTimelineFragment,
} from '../domain/workbenchTimelineFragment';
import {
  addWorkbenchTimelineFragment,
  deleteWorkbenchTimelineFragment,
  duplicateWorkbenchTimelineFragment,
  importWorkbenchTimelineFragmentLibrary,
  loadWorkbenchTimelineFragmentLibrary,
  serializeWorkbenchTimelineFragmentLibrary,
} from '../domain/workbenchTimelineFragmentStorage';
import {
  createWorkbenchProjectPngFileName,
  createWorkbenchProjectPngMetadata,
  embedWorkbenchProjectInPng,
} from '../domain/workbenchPngProject';
import {
  bindWorkbenchRuntimeSampleCaptures,
  mergeWorkbenchRuntimeSampleCaptures,
  normalizeWorkbenchRuntimeSampleCaptures,
} from '../domain/workbenchRuntimeSampleCapture';
import {
  WORKBENCH_FRAME_MS,
  formatFrameTime,
  frameToMs,
  msToFrame,
  snapMsToFrame,
} from '../domain/timebase';
import {
  CN_PLANNING_MODE,
  createCnPlanningActionDraft,
  createCnPlanningSwitchDraft,
  normalizeCnPlanning,
  normalizeCnPlanningTeamSlots,
  normalizeCnPlanningSelection,
  normalizeCnPlanningActionDrafts,
  resolveCnPlanningSource,
  isCnBossPlanningSnapshot,
  validateCnPlanningActions,
} from '../domain/cnPlanningDraft';
import CnPlanningCalculationPanel from '../features/workbench/CnPlanningCalculationPanel.vue';
import CnPlanningSwitchPanel from '../features/workbench/CnPlanningSwitchPanel.vue';
import CnBossReleasePanel from '../features/workbench/CnBossReleasePanel.vue';
import CnPlanningTeamSlots from '../features/workbench/CnPlanningTeamSlots.vue';
import CnPlanningCharacterSelect from '../features/workbench/CnPlanningCharacterSelect.vue';
import CnLibraryDragGhost from '../features/workbench/CnLibraryDragGhost.vue';
import CnDirectLoadoutModal from '../features/workbench/CnDirectLoadoutModal.vue';
import CnWorkbenchTooltip from '../features/workbench/CnWorkbenchTooltip.vue';
import CnActorPanelDetailModal from '../features/workbench/CnActorPanelDetailModal.vue';
import { buildCnActorPanelDetail } from '../domain/cnPanelDetailProjection';
import CnTeamBonusModal from '../features/workbench/CnTeamBonusModal.vue';
import { IS_CN_PUBLIC_BETA } from '../domain/buildProfile';
import { IS_CN_BOSS_RELEASE, CN_BOSS_RELEASE_SCOPE, CN_BOSS_RELEASE_EXAMPLES, CN_PUBLIC_BETA_QUICK_START_EXAMPLE_ID, createCnBossReleaseDraft, inspectCnBossReleaseActions, applyCnBossReleaseScope,isCnBossReleaseActionAllowed,withCnBossLoadoutReference } from '../domain/cnBossRelease';
import {CN_NEW_PLANNING_CATALOG} from '../data/cnCurrentPlanningCatalog';
import publicCultivationCatalog from '../data/cn3217420CultivationCatalog.json';
import liveCultivationCatalog from '../data/cn35102511CultivationCatalog.json';
import { CN_LIVE_35102511_SOURCE_ID } from '../simulation/compiler/cnSourceSnapshot';
import {
  buildCnDefaultPetSelection,
  buildCnNewHeroDefaultBaseline,
} from '../domain/cnLoadoutDefaults';
import {
  buildCnActionDiagnosticsMap,
  resolveCnFullReportViewState,
  resolveCnCombatReportSyncState,
  resolveCnCombatReportDialogCritProps,
  alignCnAppendStartMs,
  isCnFormalPlanningReport,
  isCnVisualTimelineReport,
  shouldApplyReportToOpenDialog,
  summarizeCnActionCounts,
} from '../features/workbench/cnWorkbenchStateHelpers';
import {
  buildCnDragLiveIndex,
  projectCnDragLiveFrame,
} from '../domain/cnDragLiveProjection';
import {getCnPlanningPets,collectCnPetDeployments,resolveCnPlanningPetMaxSp,CN_PET_COMBAT_PANEL_FIELDS,CN_PET_JOINT_STRIKE_SLOT} from '../domain/cnPetPlanning';
import {
  normalizeCnHeroFavorabilityLevel,
  normalizeCnHomeTotems,
  normalizeCnPetCodex,
  normalizeCnPetFavorabilityLevel,
  normalizeCnPetGeneSlots,
  normalizeCnPetPotentialLevels,
  resolveCnHomeTotemBonuses,
  resolveCnPetCodexBonus,
} from '../domain/cnPanelCultivation';
import * as cnPlanningTimelineApi from '../domain/cnPlanningTimeline';
import { formatCnSkillNameWithHitLabel, resolveCnSpecialHitLabel } from '../domain/cnSpecialHitLabels';
import { listCnChargeTierPresets } from '../domain/cnChargeTierPresets';
import {
  classifyCnHandoffState,
  formatCnHandoffPointLabel,
  hasCnVerifiedEffectSafe,
  isCnLibraryHiddenAction,
  resolveCnDodgeAttackPresentation,
  sanitizeCnHandoffRuler,
} from '../features/workbench/cnCoreBuffPresentation';
import {projectCnPlanningTimeline,getCnPlanningActionPresentation,CN_PLANNING_INPUT_STEP_MS,snapCnPlanningInputMs,resolveCnPlanningMovedStarts,suggestCnPlanningAppendStart,suggestCnPlanningSwitchStart,resolveCnPlanningAppendSuggestion,resolveCnPlanningSwitchSuggestion,projectCnHandoffRuler,snapCnHandoffRuler,resolveCnCooldownReadySnapPoints,resolveCnActionSwitchSnapPoints,lookupCnStaticActionBestCutoffMs,lookupCnStaticHandoffEntry,resolveCnStaticHandoffGuide,resolveCnNextPresentationHint} from '../domain/cnPlanningTimeline';
import { createCnRecoveredBattleAxis, loadCnRecoveredChargingPrograms, projectCnRecoveredActionBlocks, projectCnRecoveredBattleReview, selectCnRecoveredReplay } from '../domain/cnRecoveredBattleAxis';
import {createCnTimelineGesturePreview} from '../features/workbench/cnTimelineGesturePreview';
import {getCnPlanningNormalChain} from '../features/workbench/cnPlanningNormalChain';
import {projectCnFullReportActionCompletions} from '../simulation/projection/cnActionCompletions';
import { CANONICAL_HASH_ALGORITHM } from '../simulation/headless/canonicalSerialization';
import {normalizeCnPlanningSwitchPlan,inspectCnPlanningSwitchPlan,getCnPlanningSwitchExternalHeroes,CN_SWITCH_OBSERVED_CHARACTER_ID} from '../domain/cnPlanningPlayerSwitches';
import { CN_PLANNING_REFERENCE_BASELINE } from '../domain/cnPlanningCalculation';
import {
  CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL,
  inspectCnCharacterPlanning,
  inspectCnTeamPlanning,
} from '../domain/cnCharacterPlanning';
import CnEnemySummaryCard from '../features/workbench/CnEnemySummaryCard.vue';
import { getCnAbyssRooms } from '../data/cnEnemyPresets';
import CnResultStrip from '../features/workbench/CnResultStrip.vue';
import CnMobileNav from '../features/workbench/CnMobileNav.vue';
import CnQuickStartEmpty from '../features/workbench/CnQuickStartEmpty.vue';
import CnPlanningCharacterCard from '../features/workbench/CnPlanningCharacterCard.vue';
import CnTimelineLayersMenu from '../features/workbench/CnTimelineLayersMenu.vue';
import { isSwitchTriggeredDerivedAction } from '../simulation/generation/switchTriggeredActionGeneration';
import { createActionExecutionPlan } from '../simulation/engine/actionExecutionPlan';
import { WORKBENCH_HEADLESS_COMBAT_CORE } from '../features/workbench/workbenchHeadlessCombatCore';
import {
  ACTION_RULE_STATUSES,
  createActionRuleDiagnostics,
} from '../simulation/runtime/actionRuleDiagnostics';
import {
  createControlledActorTimeline,
  resolveControlledActorAt,
} from '../simulation/runtime/controlledActorTimeline';
import { createWorkbenchProfileCompatibilityReport } from '../simulation/mechanics/threeValueMechanicsProfileCatalog';
import { createVerifiedActionVariantRuntime } from '../simulation/mechanics/verifiedActionVariantRuntime';
import { projectScenarioEffectiveActionTimeline } from '../simulation/mechanics/actionEffectiveTimeline';
import {
  getProjectSimulationSkillDiagnosticsStatus,
  installProjectSimulationSkillDiagnostics,
} from '../simulation/projection/projectSimulationResult';
import { projectEffectRuntimeIntervals } from '../simulation/projection/projectEffectIntervals';
import { projectCycleSections } from '../simulation/projection/projectCycleSections';
import { projectCycleBoundaryInheritance } from '../simulation/projection/projectCycleBoundaryInheritance';
import { projectWorkbenchScenarioComparison } from '../simulation/projection/projectScenarioComparison';

const CanonicalTraceInspectorPanel = defineAsyncComponent(
  () => import('../features/workbench/CanonicalTraceInspectorPanel.vue')
);
const WorkbenchMachineAxisDialog = IS_CN_BOSS_RELEASE ? null : defineAsyncComponent(
  () => import('../features/workbench/WorkbenchMachineAxisDialog.vue')
);
const WorkbenchScenarioComparisonDialog = defineAsyncComponent(
  () => import('../features/workbench/WorkbenchScenarioComparisonDialog.vue')
);
const WorkbenchAnalysisReportDialog = defineAsyncComponent(
  () => import('../features/workbench/WorkbenchAnalysisReportDialog.vue')
);
const CnAutoSearchModal = defineAsyncComponent(() => import('../features/workbench/CnAutoSearchModal.vue'));
const CnCombatReportDialog=defineAsyncComponent(()=>import('../features/workbench/CnCombatReportDialog.vue'));
const CnHitOriginGraphDialog=defineAsyncComponent(()=>import('../features/workbench/CnHitOriginGraphDialog.vue'));
const CnBattleLabDialog=defineAsyncComponent(()=>import('../features/workbench/CnBattleLabDialog.vue'));
const CnTimelineReviewDetail=defineAsyncComponent(()=>import('../features/workbench/CnTimelineReviewDetail.vue'));
const CnRightAnalysisPanel=defineAsyncComponent(()=>import('../features/workbench/CnRightAnalysisPanel.vue'));
const CnReportResourceCurves=defineAsyncComponent(()=>import('../features/workbench/CnReportResourceCurves.vue'));
const WorkbenchPresetLibraryDialog = defineAsyncComponent(
  () => import('../features/workbench/WorkbenchPresetLibraryDialog.vue')
);
const WorkbenchScenarioBar = defineAsyncComponent(
  () => import('../features/workbench/WorkbenchScenarioBar.vue')
);
const WorkbenchCycleSectionPanel = defineAsyncComponent(
  () => import('../features/workbench/WorkbenchCycleSectionPanel.vue')
);
const WorkbenchLayoutBar = defineAsyncComponent(
  () => import('../features/workbench/WorkbenchLayoutBar.vue')
);
const WorkbenchProjectDropOverlay = defineAsyncComponent(
  () => import('../features/workbench/WorkbenchProjectDropOverlay.vue')
);
const WorkbenchConfigurationLibraryPanel = defineAsyncComponent(
  () => import('../features/workbench/WorkbenchConfigurationLibraryPanel.vue')
);
const ActionRuleDiagnosticsPanel = defineAsyncComponent(
  () => import('../features/workbench/ActionRuleDiagnosticsPanel.vue')
);
const EffectTimelinePanel = defineAsyncComponent(
  () => import('../features/workbench/EffectTimelinePanel.vue')
);
const EnemyPanel = defineAsyncComponent(
  () => import('../features/workbench/EnemyPanel.vue')
);
const TeamLoadoutPanel = defineAsyncComponent(
  () => import('../features/workbench/TeamLoadoutPanel.vue')
);
const WorkbenchLoadoutPicker = defineAsyncComponent(
  () => import('../features/workbench/WorkbenchLoadoutPicker.vue')
);

const workbenchSeed = getWorkbenchSeed();
const gameData = getWorkbenchGameData();
const loadoutOptions = getWorkbenchLoadoutOptions();
const kiboActionsById = ref(new Map());
const kiboActionCatalogLoaded = ref(false);
const actionLibraryKibos = computed(() =>
  loadoutOptions.kibos.map(kibo => ({
    ...kibo,
    actions: kiboActionsById.value.get(Number(kibo.id)) ?? [],
  }))
);
const NEW_ACTION_INSERT_GAP_MS = frameToMs(60);
const WORKBENCH_HISTORY_LIMIT = 50;
const DEFAULT_WORKBENCH_LEFT_PANEL_WIDTH = 260;
const DEFAULT_WORKBENCH_RIGHT_PANEL_WIDTH = 300;
const WORKBENCH_PRESET_LIBRARY_PARAM = 'presets';
const WORKBENCH_RUNTIME_NAVIGATION_SHORTCUT_SOURCE =
  'workbench-keyboard-runtime-navigation';
const TIMELINE_PLAYBACK_RATES = new Set([0.5, 1, 1.5, 2]);
const DEFAULT_STATE_CURVE_LAYER_FILTERS = {
  applied: true,
  candidate: true,
  sampled: false,
  placeholder: false,
};

function readWorkbenchPerformanceClock() {
  return globalThis.performance?.now?.() ?? Date.now();
}

async function ensureVerifiedCombatMechanicsForInsertion() {
  if (
    mechanicsProfileSelection.value?.profileId !==
    VERIFIED_WORKBENCH_MECHANICS_PROFILE_ID
  ) {
    return true;
  }
  try {
    await loadVerifiedCombatMechanicsPackage();
    return true;
  } catch {
    return false;
  }
}

const AUTO_DELAY_NOTE_PATTERN =
  /^(?:自动推迟：同轨已有动作占用，已从|约束辅助：已从) \d+(?:\.\d+)?ms 调整到 \d+(?:\.\d+)?ms。$/;
// Restore the mode before the first reactive render. Restoring it only in
// onMounted would render/compile a legacy demo before a saved CN plan appears.
function readInitialCnPlanningDraft() {
  try {
    const draft = loadWorkbenchDraft(getLocalStorage());
    return draft?.cnPlanning?.mode === CN_PLANNING_MODE ? draft : null;
  } catch {
    return null;
  }
}
function withPublicBetaDefaultCrit(draft) {
  if (!IS_CN_PUBLIC_BETA || !draft) return draft;
  const baseline = draft.projectTransport?.cnPlanningReferenceBaseline ?? {};
  return {
    ...draft,
    projectTransport: {
      ...(draft.projectTransport ?? {}),
      cnPlanningReferenceBaseline: {
        ...baseline,
        nativePanel: 1,
        ordinaryCritical: CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL,
      },
    },
  };
}
function createInitialWorkbenchState() {
  if (IS_CN_PUBLIC_BETA) {
    return withPublicBetaDefaultCrit(
      createCnBossReleaseDraft(createWorkbenchScenarioDraftSnapshot(), 'blank-team', CN_NEW_PLANNING_CATALOG)
    );
  }
  const demo = createDefaultWorkbenchDemoDraftState();
  return IS_CN_BOSS_RELEASE ? createCnBossReleaseDraft(demo) : demo;
}
const initialDraft = readInitialCnPlanningDraft() ?? createWorkbenchDraftSnapshot(
  {
    ...createInitialWorkbenchState(),
    mechanicsProfileSelection:
      createVerifiedWorkbenchMechanicsProfileSelection(),
  },
  null
);
const selection = ref({ ...initialDraft.selection });
const teamSlots = ref(initialDraft.teamSlots.map(slot => ({ ...slot })));
const actorConfigs = ref([...initialDraft.actorConfigs]);
const enemyConfig = ref({ ...initialDraft.enemyConfig });
const gameDataBinding = ref(
  cloneWorkbenchHistoryValue(initialDraft.gameDataBinding)
);
const configurationLibrary = ref(
  cloneWorkbenchHistoryValue(initialDraft.configurationLibrary)
);
const configurationSelection = ref(
  cloneWorkbenchHistoryValue(initialDraft.configurationSelection)
);
const mechanicsProfileSelection = ref(
  cloneWorkbenchHistoryValue(initialDraft.mechanicsProfileSelection)
);
const segmentSplitOptions = ref({ ...initialDraft.segmentSplitOptions });
const actionDrafts = ref([...initialDraft.actionDrafts]);
const cnPlanning = ref(normalizeCnPlanning(initialDraft.cnPlanning));
const isCnPlanning = computed(() => cnPlanning.value.mode === CN_PLANNING_MODE);
const cnPlanningSource = computed(() => resolveCnPlanningSource(cnPlanning.value));
const isPublicCnPlanning = computed(() => isCnBossPlanningSnapshot(cnPlanning.value?.source?.sourceSnapshotId));
const cnCompactWorkbench = computed(() => isCnPlanning.value && isPublicCnPlanning.value);
const CN_WORKBENCH_THEME_KEY = 'cn-workbench-theme';
const CN_WORKBENCH_DENSITY_KEY = 'cn-workbench-track-density';
function readStoredCnWorkbenchTheme() {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem?.(CN_WORKBENCH_THEME_KEY) : null;
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}
function readStoredCnTrackDensity() {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem?.(CN_WORKBENCH_DENSITY_KEY) : null;
    return raw === 'compact' ? 'compact' : 'standard';
  } catch {
    return 'standard';
  }
}
const cnWorkbenchTheme = ref(readStoredCnWorkbenchTheme());
const cnTrackDensity = ref(readStoredCnTrackDensity());
const cnOverlayLayers = ref({ hits: true, buffs: true, cooldowns: true, marks: true, operations: true, timeStop: true, internalBuffs: false });
const cnFocusItem = ref(null);
const cnCurvesCollapsed = ref(
  typeof window !== 'undefined' &&
  (typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 767px)').matches
    : window.innerWidth <= 767)
);
const cnMobileTab = ref('timeline');
const cnCharacterCardTab = ref('role');
const cnFocusEquipSlotId = ref(null);
const cnFocusEquipNonce = ref(0);
const cnReportInitialLens = ref('attribution');
const CN_WORKBENCH_AUTO_CALC_KEY = 'cn-workbench-auto-calc';
function readStoredCnAutoCalc() {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem?.(CN_WORKBENCH_AUTO_CALC_KEY) === '1';
  } catch {
    return false;
  }
}
const cnAutoCalc = ref(readStoredCnAutoCalc());
const cnPendingInitialFullCalc = ref(
  IS_CN_BOSS_RELEASE &&
    (initialDraft.actionDrafts?.length ?? 0) > 0 &&
    !selectCnRecoveredReplay(initialDraft.projectTransport?.cnRecoveredBattle)
);
const cnLastFullResultReport = shallowRef(null);
const cnLastFullResultCritKey = ref('');
const cnEditOverlay = shallowRef(null);
const cnEditOverlayKey = ref('');
const cnEditOverlayContextKey = ref('');
const cnEditOverlayError = ref('');
let cnEditOverlayRevisionSeq = 0;
const cnFullReportRefreshing = ref(false);
let cnAutoFullTimer = null;
watch(cnAutoCalc, enabled => {
  try {
    if (typeof window !== 'undefined') window.localStorage?.setItem?.(CN_WORKBENCH_AUTO_CALC_KEY, enabled ? '1' : '0');
  } catch { /* ignore storage restrictions */ }
});

function toggleCnWorkbenchTheme() {
  cnWorkbenchTheme.value = cnWorkbenchTheme.value === 'light' ? 'dark' : 'light';
}
watch(
  [cnCompactWorkbench, cnWorkbenchTheme],
  ([compact, theme]) => {
    try {
      if (typeof window !== 'undefined') window.localStorage?.setItem?.(CN_WORKBENCH_THEME_KEY, theme);
    } catch { /* ignore storage restrictions */ }
    if (typeof document !== 'undefined' && document.documentElement) {
      if (compact) document.documentElement.dataset.theme = theme;
      else delete document.documentElement.dataset.theme;
    }
  },
  { immediate: true }
);
watch(cnTrackDensity, density => {
  try {
    if (typeof window !== 'undefined') window.localStorage?.setItem?.(CN_WORKBENCH_DENSITY_KEY, density);
  } catch { /* ignore storage restrictions */ }
});

const cnTimelineGrid = ref(null);
const cnPlanningTeamControls = ref(null);
const cnTeamSlotNotice = ref('');
const cnPlanningActionNotice = ref('');
let cnPlanningActionNoticeTimer = null;
function clearCnPlanningActionNotice() {
  clearTimeout(cnPlanningActionNoticeTimer);
  cnPlanningActionNoticeTimer = null;
  cnPlanningActionNotice.value = '';
}
function showCnPlanningActionNotice(message) {
  const text = String(message ?? '').trim();
  clearTimeout(cnPlanningActionNoticeTimer);
  cnPlanningActionNoticeTimer = null;
  if (!text) {
    cnPlanningActionNotice.value = '';
    return;
  }
  cnPlanningActionNotice.value = text;
  cnPlanningActionNoticeTimer = setTimeout(() => {
    cnPlanningActionNoticeTimer = null;
    cnPlanningActionNotice.value = '';
  }, 8000);
}
const cnInspectorMode = ref('');
const cnInspectorCloseButton = ref(null);
const cnInspectorPanels = [
  { id: 'target', label: '敌人' },
  { id: 'build', label: '培养与配装', requiresActor: true },
  { id: 'pet', label: '奇波', requiresActor: true },
  { id: 'switch', label: '切人', requiresActor: true },
];
let cnInspectorAnchor = null;
const cnPlanningVersionLabel = computed(() => cnPlanning.value?.source?.dataBuild==='35102511' ? '正式服' :
  isPublicCnPlanning.value ? '公测' : '三测');
const cnTimelineReport=shallowRef(null),cnTimelineReportKey=ref(''),cnTimelineStatus=ref('idle'),cnTimelineError=ref('');
const cnReviewEnabled = ref(false);
const cnTimelineReviewIds = shallowRef([]);
const cnTimelineReviewLayers = ref({ hits: true, effects: true, cooldowns: true, curves: true });
const cnRecoveredRecord = shallowRef(null);
const cnRecoveredReplay = computed(() => selectCnRecoveredReplay(projectTransport.value?.cnRecoveredBattle));
const cnStaticFirstPlanning = computed(() =>
  Boolean(cnCompactWorkbench.value && isPublicCnPlanning.value && !cnRecoveredReplay.value)
);
const cnRecoveredLog = computed(() => cnRecoveredRecord.value?.id === cnRecoveredReplay.value?.captureId
  ? cnRecoveredRecord.value?.log ?? null : null);
const cnRecoveredReview = computed(() => cnRecoveredLog.value
  ? projectCnRecoveredBattleReview(cnRecoveredLog.value, cnRecoveredReplay.value) : null);
const cnRecoveredClockReport = computed(() => cnRecoveredLog.value?.metricsByBasis ? cnRecoveredLog.value : null);
const cnTimelineRecordedPauses = computed(() => {
  const windows = cnRecoveredReview.value?.pauseWindows ?? cnRecoveredReplay.value?.pauseWindows;
  const log = cnRecoveredLog.value;
  if (!windows || log?.clockTrace?.origin !== 'room-sync') return windows;
  const syncAt = new Map(log.events.filter(event => event.type === 'pause')
    .map(event => [event.sourceLine, event.axisMs]));
  return windows.map(window => {
    const axisStartMs = syncAt.get(window.startLine);
    const axisEndMs = syncAt.get(window.endLine);
    return Number.isFinite(axisStartMs) && axisEndMs > axisStartMs ? { ...window, axisStartMs, axisEndMs } : window;
  });
});
const cnCapturedLayers = ref({ hit: true, buff: false, process: false });
const cnCapturedLayerOptions = [
  { id: 'hit', label: '逐击回执' }, { id: 'buff', label: 'Buff 回执' }, { id: 'process', label: '过程回执' },
];
const cnTimelineLayerOptions = [
  { id: 'hits', label: '命中点' },
  { id: 'effects', label: 'Buff 与层数' },
  { id: 'cooldowns', label: '冷却' },
  { id: 'curves', label: '生命、韧性和能量' },
];
const cnAppendQueue=ref([]);
const cnNormalChainRunning=ref(false);
let cnNormalChainSequence=0,cnNormalChainJob=null;
const cnHandoffVerifyRunning=ref(false);
let cnHandoffVerifySequence=0,cnHandoffVerifyJob=null;
const CN_HANDOFF_GUIDE_CACHE_LIMIT = 32;
const cnVerifiedHandoffGuides=shallowRef({contextKey:'',buckets:new Map()});
const cnAppendCompletion=new Set();
let cnTimelineTimer=null,cnTimelineJob=null,cnTimelineSequence=0;
let cnPlanningWorker=null,cnGesturePlanningWorker=null,cnPlanningWorkerDisposed=false;
const cnMovePreview=shallowRef(null);
const cnMovePreviewController=createCnTimelineGesturePreview({getWorker:()=>getCnPlanningWorker('gesture'),onChange:value=>{cnMovePreview.value=value;}});
const cnMovePreviewReportKey=computed(()=>cnMovePreview.value?.reportKey);
const cnMovePreviewReportContextKey=computed(()=>cnGestureReportContextKey(cnMovePreviewReportKey.value));
const cnMovePreviewDisplay=computed(()=>{
  const preview=cnMovePreview.value;
  if(!preview)return null;
  let actions=preview.previewActions??preview.options.actions;
  if(preview.options.normalChain&&preview.report?.normalChainPlan){
    const chain=preview.report.normalChainPlan.actions,delta=preview.options.normalChain.startMs-chain[0].startMs;
    actions=[...preview.options.actions,...chain.map(action=>({...action,startMs:action.startMs+delta}))];
  }
  const contextKey=cnHandoffContextKey.value;
  const reportContextKey=preview.report?cnMovePreviewReportContextKey.value:cnTimelineReportContextKey.value;
  const current=preview.status==='ready'&&preview.reportKey===preview.key&&reportContextKey===contextKey;
  const projected=projectCnPlanningTimeline({planning:cnPlanning.value,actions,report:preview.report??cnTimelineReport.value,
    baseline:cnPlanningExecutionBaseline.value,baselinesByCharacter:cnPlanningBaselinesByCharacter.value,
    teamSlots:teamSlots.value,initialActorId:cnPlanningSwitchState.value.initialActorId,
    petDeployments:cnPlanningPetDeployments.value,
    current,reportContextKey,contextKey,optimalDisplayCutoff:!cnRecoveredReplay.value,prefixKey:cnActiveHandoffPrefixKey.value||undefined});
  const conflict=current&&projected.find(action=>action.timingWarning);
  return {...preview,actions:projected,...(conflict?{status:'blocked',error:conflict.timingWarning}:{})};
});
const cnPlanningActorSelected = computed(() => cnPlanningActors.value.length > 0);
const cnAvailableHeroes = computed(() => (cnPlanningSource.value.heroes ?? []).filter(hero =>
  !IS_CN_BOSS_RELEASE || isPublicCnPlanning.value || CN_BOSS_RELEASE_SCOPE.characterIds.includes(hero.characterId)));
const cnPlanningActionSelected = ref(false);
const cnPlanningActors = computed(() => teamSlots.value.flatMap(slot => {
  const hero = cnPlanningSource.value.heroes?.find(item => item.characterId === Number(slot.characterId));
  return hero ? [{ id: `actor-${hero.characterId}`, characterId: hero.characterId, name: hero.name, role: '角色', loadout: {} }] : [];
}));
const cnPlanningActiveHero = computed(() => cnPlanningSource.value.heroes?.find(item =>
  item.characterId === Number(selection.value.characterId) && cnPlanningActors.value.some(actor => actor.characterId === item.characterId)
) ?? cnPlanningSource.value.heroes?.find(item => cnPlanningActors.value.some(actor => actor.characterId === item.characterId)));
const cnPlanningLibraryActorId = computed(() => cnPlanningActiveHero.value ? `actor-${cnPlanningActiveHero.value.characterId}` : '');
const cnInspectorHeading = computed(() => {
  const mode = cnInspectorMode.value;
  if (mode === 'build' || mode === 'pet')
    return `${cnPlanningActiveHero.value?.name ?? '角色'} · ${cnInspectorPanels.find(panel => panel.id === mode).label}`;
  return mode === 'target' ? '敌人配置' : '切人与初始前台';
});
const cnPlanningActions = computed(() => {
  const usePartialOverlay = Boolean(
    cnCompactWorkbench.value &&
    !cnRecoveredReplay.value &&
    cnEditOverlay.value?.kind === 'cn-edit-overlay' &&
    cnEditOverlayKey.value === cnTimelineInputKey.value &&
    !(cnTimelineReportKey.value === cnTimelineInputKey.value && cnTimelineReport.value?.kind === 'cn-headless-result-report') &&
    !cnFullReportError.value,
  );
  return projectCnRecoveredActionBlocks(projectCnPlanningTimeline({planning:cnPlanning.value,actions:actionDrafts.value,
    report:cnRecoveredReplay.value ? null : (usePartialOverlay ? cnEditOverlay.value : cnTimelineReport.value),
    current:usePartialOverlay ? true : cnTimelineReportKey.value===cnTimelineInputKey.value,
    baseline:cnPlanningExecutionBaseline.value,baselinesByCharacter:cnPlanningBaselinesByCharacter.value,
    teamSlots:teamSlots.value,initialActorId:cnPlanningSwitchState.value.initialActorId,
    petDeployments:cnPlanningPetDeployments.value,
    reportContextKey:usePartialOverlay ? cnHandoffContextKey.value : cnTimelineReportContextKey.value,
    contextKey:cnHandoffContextKey.value,
    optimalDisplayCutoff:!cnRecoveredReplay.value,
    prefixKey:cnActiveHandoffPrefixKey.value||undefined,
    actionIssues:cnCompactWorkbench.value && !cnRecoveredReplay.value ? cnPlanningCalculationSupport.value.actionIssues : undefined}),
    cnRecoveredReplay.value).map(action => {
      const dodgeAtk = resolveCnDodgeAttackPresentation(action, {
        report: cnRecoveredReplay.value || cnTimelineReportKey.value !== cnTimelineInputKey.value ? null : cnTimelineReport.value,
      });
      if (!dodgeAtk) return action;
      return {
        ...action,
        actionKind: dodgeAtk.actionKind,
        name: dodgeAtk.shortName,
        flavorName: dodgeAtk.flavorText,
        nativeSkillName: dodgeAtk.nativeSkillName,
        timelineName: dodgeAtk.timelineName,
        shortName: dodgeAtk.shortName,
      };
    });
});
const cnConflictActions = computed(() => cnPlanningActions.value.filter(action => action.timingWarning && !action.sourceTriggeredFragment));
const cnSelectedConflictIndex = computed(() => cnConflictActions.value.findIndex(action => action.id === selectedActionId.value));
const cnActiveConflict = computed(() => cnConflictActions.value[Math.max(cnSelectedConflictIndex.value, 0)]);
const cnConflictLocation = computed(() => {
  const action = cnActiveConflict.value;
  if (!action) return '';
  const owner = cnPlanningActors.value.find(actor => actor.id === action.actorId);
  const petId = action.type === 'kiboEvent' && cnPlanningPetByCharacter.value[owner?.characterId]?.petId;
  const petName = petId && cnPlanningPets.value.find(pet => pet.id === petId)?.name;
  return [owner?.name, petName, action.timelineName ?? action.name, `${(action.startMs / 1000).toFixed(2)} 秒`].filter(Boolean).join(' · ');
});
const cnUnlocatedIssue = computed(() => {
  if (cnTimelineStatus.value !== 'blocked') return '';
  if (cnTimelineError.value) return cnTimelineError.value;
  const { issues, actionIssues = [] } = cnPlanningCalculationSupport.value;
  const linked = new Set(actionIssues.map(issue => issue.message));
  return issues.filter(message => !linked.has(message)).join('；');
});
const cnPlanningNormalChainDefinition=computed(()=>getCnPlanningNormalChain(cnPlanningSource.value.catalog,cnPlanningActiveHero.value?.characterId));
const cnPlanningActionCatalog=computed(()=>cnPlanningActiveHero.value?{...cnPlanningActiveHero.value,
  normalChainSkillId:cnPlanningNormalChainDefinition.value?.entrySkillId??null,
  sourceSnapshotId:cnPlanning.value.source?.sourceSnapshotId,
  actions:cnPlanningActiveHero.value.actions.filter(action=>!isCnLibraryHiddenAction(action)&&
    (action.actionKind!=='pet-command'||IS_CN_BOSS_RELEASE&&cnPlanningActivePet.value)&&
    (action.actionKind!=='joint-attack'||IS_CN_BOSS_RELEASE&&cnPlanningActivePet.value)&&
    (!IS_CN_BOSS_RELEASE||isCnBossReleaseActionAllowed(cnPlanningActiveHero.value.characterId,action.skillId,cnPlanning.value.source?.sourceSnapshotId)))
    .map(action=>{
      const presented = getCnPlanningActionPresentation(action.skillId,0,action,cnPlanning.value.source?.sourceSnapshotId);
      const timelineEntryType = isPublicCnPlanning.value&&action.actionKind==='pet-command'?'kiboEvent':'skill';
      const isChain = action.skillId===cnPlanningNormalChainDefinition.value?.entrySkillId;
      const frames = Number(action.planningDurationFrames);
      const staticCutoff = isPublicCnPlanning.value
        ? lookupCnStaticActionBestCutoffMs({
            sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
            characterId: cnPlanningActiveHero.value.characterId,
            skillId: action.skillId,
            formIndex: 0,
            actionKind: action.actionKind,
          })
        : null;
      const staticEntry = isPublicCnPlanning.value && action.actionKind === 'dodge'
        ? lookupCnStaticHandoffEntry({
            sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
            characterId: cnPlanningActiveHero.value.characterId,
            skillId: action.skillId,
            formIndex: 0,
            actionKind: 'dodge',
          })
        : null;
      const dodgeNominalDeltaMs = staticEntry?.transitions?.dodge?.status === 'verified' &&
        Number.isFinite(staticEntry.transitions.dodge.safeDeltaMs) && staticEntry.transitions.dodge.safeDeltaMs > 0
        ? staticEntry.transitions.dodge.safeDeltaMs
        : (Number.isFinite(staticEntry?.naturalStopDeltaMs) && staticEntry.naturalStopDeltaMs > 0 ? staticEntry.naturalStopDeltaMs : null);
      const bestCutoffDeltaMs = dodgeNominalDeltaMs ?? staticCutoff?.bestCutoffDeltaMs ?? null;
      const naturalStopDeltaMs = staticCutoff?.naturalStopDeltaMs ?? null;
      const hasJointStrikeTarget = Boolean(
        cnPlanningCalculationSupport.value.targetEnemyPreset?.jointStrikeTarget != null ||
        cnPlanningGlobalBaseline.value.targetJointStrikeEnemyId != null
      );
      const estimatedDurationMs = isChain
        ? Math.max(1600, Math.round((((Number.isFinite(frames) && frames > 0 ? frames : 30) * (cnPlanningNormalChainDefinition.value?.maxInputs ?? 4)) / 60) * 1000))
        : (bestCutoffDeltaMs ?? naturalStopDeltaMs ?? (Number.isFinite(frames) && frames > 30 ? Math.round((frames / 60) * 1000) : 1200));
      return {
        ...presented,
        timelineEntryType,
        planningDurationFrames: action.planningDurationFrames ?? null,
        estimatedDurationMs,
        bestCutoffDeltaMs,
        naturalStopDeltaMs,
        hasJointStrikeTarget,
      };
    })}:null);
const cnPlanningTimelineEntries=computed(()=>(cnPlanningActionCatalog.value?.actions??[]).map(action=>({type:action.timelineEntryType,skillId:action.skillId,
  label:action.standardName??action.name,icon:action.icon,timingSource:CN_PLANNING_MODE,
  ...(action.skillId===cnPlanningActionCatalog.value?.normalChainSkillId?{normalAttackMode:'chain'}:{})})));

let reconcilingAttackInputIntentGroups = false;
const actionRelations = ref([...initialDraft.actionRelations]);
const timelineDurationMs = ref(
  normalizeWorkbenchTimelineDuration(initialDraft.durationMs)
);
const cycleBoundaries = ref([...initialDraft.cycleBoundaries]);
const initialRuntimeState = ref(
  cloneWorkbenchHistoryValue(initialDraft.initialRuntimeState)
);
const combatScenario = ref(
  normalizeCombatScenario(initialDraft.combatScenario)
);
const projectIdentity = ref(
  cloneWorkbenchHistoryValue(initialDraft.projectIdentity)
);
const projectTransport = shallowRef(
  cloneWorkbenchHistoryValue(initialDraft.projectTransport)
);
const cnPlanningPetByCharacter=computed(()=>projectTransport.value?.cnPlanningPetByCharacter??{});
const cnPlanningPetSelectElement=ref(null);
const cnPlanningPetSelection=computed(()=>cnPlanningPetByCharacter.value[cnPlanningActiveHero.value?.characterId]??null);
const cnPlanningPets=computed(()=>getCnPlanningPets(cnPlanning.value.source?.sourceSnapshotId));
const cnPlanningActivePet=computed(()=>cnPlanningPets.value.find(pet=>pet.id===cnPlanningPetSelection.value?.petId));
const cnPlanningTimelineTopology=computed(()=>isPublicCnPlanning.value?{
  teamSlots: teamSlots.value,
  actorGroups:cnPlanningActors.value.map(actor=>({actorId:actor.id,characterId:actor.characterId,
    actionLane:{laneId:actor.id},
    kiboLane:{laneId:`kibo-${actor.id}`,kiboId:cnPlanningPetByCharacter.value[actor.characterId]?.petId??null},
  })),
}:null);
const cnCurrentPetDeployments = computed(() => cnPlanningPets.value.length
  ? collectCnPetDeployments(teamSlots.value, cnPlanningPetByCharacter.value) : []);
const cnPlanningPetDeployments = computed(() => IS_CN_BOSS_RELEASE ? cnCurrentPetDeployments.value : []);
const cnHomeTotems = computed(() => normalizeCnHomeTotems(projectTransport.value?.cnHomeTotems));
const cnPetCodex = computed(() => normalizeCnPetCodex(projectTransport.value?.cnPetCodex));
const cnTeamBonusOpen = ref(false);
const cnTeamBonusButton = ref(null);
const cnTeamBonusConfiguredCount = computed(() => {
  const species = new Set(cnCurrentPetDeployments.value.map(row => row.petId));
  const rewardCount = [...species].reduce((total, petId) =>
    total + resolveCnPetCodexBonus({ petId, cnPetCodex: cnPetCodex.value }).claimedRewardIds.length, 0);
  return resolveCnHomeTotemBonuses(cnHomeTotems.value).totalActiveCount + rewardCount;
});
const cnCultivationPlanningOptions = () => ({
  ...(cnPlanningPetDeployments.value.length ? { petDeployments: cnPlanningPetDeployments.value } : {}),
  ...(isPublicCnPlanning.value ? { cnHomeTotems: cnHomeTotems.value, cnPetCodex: cnPetCodex.value } : {}),
});

function updateCnTeamBonus(key, value) {
  if (!isPublicCnPlanning.value || cnRecoveredReplay.value) return;
  const current = key === 'cnHomeTotems' ? cnHomeTotems.value : cnPetCodex.value;
  if (JSON.stringify(current) === JSON.stringify(value)) return;
  recordWorkbenchHistorySnapshot();
  projectTransport.value = { ...projectTransport.value, [key]: value };
  markDraftDirty();
}

function closeCnTeamBonus() {
  cnTeamBonusOpen.value = false;
}
const cnPlanningGlobalBaseline = computed(() => ({ ...CN_PLANNING_REFERENCE_BASELINE, ...projectTransport.value?.cnPlanningReferenceBaseline }));
const cnPlanningBaselinesByCharacter=computed(()=>Object.fromEntries(teamSlots.value.filter(slot=>slot.characterId!=null).map((slot,index)=>{
  const global=cnPlanningGlobalBaseline.value;
  const globalWithoutSpecial = Object.hasOwn(global, 'initialSpecialResources')
    ? (() => { const copy = { ...global }; delete copy.initialSpecialResources; return copy; })()
    : global;
  const fallback=index===0?globalWithoutSpecial:{...CN_PLANNING_REFERENCE_BASELINE,characterLevel:global.characterLevel,nativePanel:global.nativePanel,initialEnergy:global.initialEnergy,ordinaryCritical:global.ordinaryCritical};
  const perChar = projectTransport.value.cnPlanningBaselinesByCharacter?.[slot.characterId];
  const merged = {...fallback,...perChar,
    targetDefense:global.targetDefense,targetToughness:global.targetToughness,targetShieldValue:global.targetShieldValue,
    targetJointStrikeEnemyId:global.targetJointStrikeEnemyId,targetEnemyPreset:global.targetEnemyPreset,
    maxHp:global.maxHp,skillTimelineEnabled:global.skillTimelineEnabled,npcCombatFrame:global.npcCombatFrame,
    ordinaryCritical:global.ordinaryCritical,ordinaryCriticalSeed:global.ordinaryCriticalSeed};
  if (perChar == null && index === 0 && Object.hasOwn(global, 'initialSpecialResources')) {
    const inherited = normalizeCnInitialSpecialResources(
      slot.characterId,
      global.initialSpecialResources,
      cnPlanning.value.source?.sourceSnapshotId,
    );
    if (Object.keys(inherited).length > 0) merged.initialSpecialResources = inherited;
  }
  return [slot.characterId, merged];
})));
const cnTotemRecipientCount = computed(() => {
  if (!isPublicCnPlanning.value || cnRecoveredReplay.value) return 0;
  return cnPlanningActors.value.filter(({ characterId }) => {
    const baseline = cnPlanningBaselinesByCharacter.value[characterId];
    return baseline?.nativePanel === 1 && !baseline.capturedOpeningPanel;
  }).length;
});
const cnCritMode = computed(() => {
  const mode = Number(cnPlanningGlobalBaseline.value.ordinaryCritical ?? 0);
  return mode === 1 || mode === 2 ? mode : 0;
});
const cnCritSeed = computed(() => cnPlanningGlobalBaseline.value.ordinaryCriticalSeed ?? 12345);
const cnPlanningReferenceBaseline=computed(()=>cnPlanningBaselinesByCharacter.value[cnPlanningActiveHero.value?.characterId]??cnPlanningGlobalBaseline.value);
const cnPlanningExecutionBaseline=computed(()=>cnPlanningActors.value.length>1?cnPlanningGlobalBaseline.value:cnPlanningReferenceBaseline.value);
const cnPlanningLoadedLoadoutCatalog=shallowRef(null),cnPlanningLoadoutError=ref('');
const cnPlanningLoadoutCatalog=computed(()=>{
  const loaded=cnPlanningLoadedLoadoutCatalog.value;
  if(loaded?.sourceSnapshotId!==cnPlanning.value.source?.sourceSnapshotId)return null;
  return IS_CN_BOSS_RELEASE?withCnBossLoadoutReference(loaded?.catalog,cnPlanningPetDeployments.value.length):loaded?.catalog;
});
let cnPlanningLoadoutLoading=null;
async function loadCnPlanningLoadoutCatalog() {
  if(cnPlanningLoadoutCatalog.value)return;
  const sourceSnapshotId=cnPlanning.value.source?.sourceSnapshotId;
  if(cnPlanningLoadoutLoading?.sourceSnapshotId===sourceSnapshotId)return cnPlanningLoadoutLoading.promise;
  cnPlanningLoadoutError.value='';
  const request={sourceSnapshotId};
  request.promise=import('../data/cnPlanningSourceData').then(module=>module.loadCnPlanningSourceLoadout(sourceSnapshotId))
    .then(catalog=>{if(cnPlanningLoadoutLoading===request)cnPlanningLoadedLoadoutCatalog.value={sourceSnapshotId,catalog};})
    .catch(error=>{if(cnPlanningLoadoutLoading===request)cnPlanningLoadoutError.value=`装配数据加载失败：${error.message}`;})
    .finally(()=>{if(cnPlanningLoadoutLoading===request)cnPlanningLoadoutLoading=null;});
  cnPlanningLoadoutLoading=request;
  return request.promise;
}
watch(
  [
    () => cnPlanning.value.source?.sourceSnapshotId,
    () =>
      Object.values(cnPlanningBaselinesByCharacter.value).some(
        baseline =>
          baseline.nativeLoadout ||
          baseline.soulessenceId ||
          (Array.isArray(baseline.nativeEquipment) && baseline.nativeEquipment.length > 0)
      ),
  ],
  ([, enabled]) => {
    if (enabled) loadCnPlanningLoadoutCatalog();
  },
  { immediate: true }
);
const cnPlanningSwitchPlan=computed(()=>normalizeCnPlanningSwitchPlan(projectTransport.value.cnPlayerSwitchPlan,{planning:cnPlanning.value,actions:actionDrafts.value,teamSlots:teamSlots.value}));
const cnPlanningSwitchState=computed(()=>inspectCnPlanningSwitchPlan({plan:cnPlanningSwitchPlan.value,planning:cnPlanning.value,actions:actionDrafts.value,teamSlots:teamSlots.value}));
const cnPlanningControlledActorTimeline=computed(()=>{
  const count = cnPlanningActors.value.length;
  if (!count || (count === 1 && (!cnCompactWorkbench.value || cnPlanningSwitchPlan.value.enabled))) return null;
  const actions=cnMovePreview.value?.options?.actions??actionDrafts.value;
  return createControlledActorTimeline({scenario:{actors:cnPlanningActors.value,time:{fps:60,durationMs:timelineDurationMs.value},
    initialRuntimeState:{controlledActor:{actorId:cnPlanningSwitchState.value.initialActorId}},
    actions:actions.filter(action=>action.type==='switch').map(action=>({...action,actorId:`actor-${action.actorCharacterId}`,targetActorId:`actor-${action.targetCharacterId}`}))}});
});
const cnPlanningSwitchExternalHeroes=computed(()=>getCnPlanningSwitchExternalHeroes(cnPlanning.value));
const cnPlanningSwitchEntryName=computed(()=>cnPlanningSource.value.heroes?.find(h=>h.characterId===CN_SWITCH_OBSERVED_CHARACTER_ID)?.actions
  .find(a=>a.skillId===cnPlanningSource.value.catalog?.calculationSupport?.entryReference?.skillId)?.name??'入场技');
const inspectCnWorkbenchPlanning=options=>options.teamSlots.filter(slot=>slot.characterId!=null).length>1?
  inspectCnTeamPlanning(options):inspectCnCharacterPlanning(options);
const cnPlanningInspectionOptions = computed(() => ({
  planning: cnPlanning.value, actions: actionDrafts.value, teamSlots: teamSlots.value, baseline: cnPlanningReferenceBaseline.value,
  observationMs:timelineDurationMs.value,
  loadoutCatalog:cnPlanningLoadoutCatalog.value,
  ...cnCultivationPlanningOptions(),
  baselinesByCharacter:cnPlanningBaselinesByCharacter.value,initialActorId:cnPlanningSwitchState.value.initialActorId,activeCharacterId:cnPlanningActiveHero.value?.characterId,
  inputPolicy:'source-windows',playerSwitches:cnPlanningSwitchState.value.playerSwitches,
}));
const cnPlanningCalculationSupport = computed(() => {
  const support = inspectCnWorkbenchPlanning(cnPlanningInspectionOptions.value);
  const releaseIssues=IS_CN_BOSS_RELEASE ? inspectCnBossReleaseActions({planning:cnPlanning.value,actions:actionDrafts.value,teamSlots:teamSlots.value}) : [];
  const issues=[...new Set([...releaseIssues,...cnPlanningSwitchState.value.issues,...support.issues])];
  return {...support,issues,supported:issues.length===0};
});
const cnPanelDetailCharacterId = ref(null);
const cnPanelDetailOpener = shallowRef(null);
const cnPanelDetailSource = shallowRef(null);
const cnPanelDetailDeployment = computed(() => {
  const id = cnPanelDetailCharacterId.value;
  return cnPlanningPetByCharacter.value[id] ?? null;
});
const cnActorPanelDetail = computed(() => {
  const characterId = cnPanelDetailCharacterId.value;
  const hero = cnPlanningSource.value.heroes?.find(row => row.characterId === characterId);
  const baseline = cnPlanningBaselinesByCharacter.value[characterId];
  if (!hero || !baseline) return null;

  const support = cnPlanningCalculationSupport.value;
  const recovered = cnRecoveredReplay.value;
  const cultivation = recovered ? null : support.members?.find(row => row.characterId === characterId)?.cultivation
    ?? (support.characterId === characterId ? support.cultivation : inspectCnWorkbenchPlanning({
      ...cnPlanningInspectionOptions.value, activeCharacterId: characterId,
    }).cultivation);
  const details = cnPanelDetailSource.value;
  const petDeployment = cnPanelDetailDeployment.value;
  const pet = cnPlanningPets.value.find(row => row.id === petDeployment?.petId);
  return buildCnActorPanelDetail({
    characterId, characterName: hero.name, hero, baseline: details?.baseline ?? baseline, cultivation,
    loadoutCatalog: cnPlanningLoadoutCatalog.value, petDeployment,
    petBaseline: { name: pet?.name, ...details?.petBaseline },
    cnHomeTotems: cnHomeTotems.value, cnPetCodex: cnPetCodex.value, isRecoveredReplay: Boolean(recovered),
  });
});

watch([
  cnPanelDetailCharacterId,
  () => cnPanelDetailDeployment.value?.petId,
  () => cnPlanningSource.value.catalog?.sourceSnapshotId,
  cnRecoveredLog, cnPlanningLoadoutCatalog,
], async ([characterId, petId, snapshotId, log, loadoutCatalog], _, onCleanup) => {
  cnPanelDetailSource.value = null;
  if (characterId == null || !isPublicCnPlanning.value) return;
  let current = true;
  onCleanup(() => { current = false; });
  if (cnRecoveredReplay.value) {
    if (!log?.recoveredAbyss?.enemies?.length || !loadoutCatalog) return;
    try {
      const [{ prepareCnRecoveredAbyssOptions }, { default: cultivation }] = await Promise.all([
        import('../domain/cnRecoveredAbyssCalculation'), import('../data/cn3217420CultivationCatalog.json'),
      ]);
      if (!current) return;
      const options = prepareCnRecoveredAbyssOptions({
        round: { log, ...log.recoveredAbyss }, catalog: cnPlanningSource.value.catalog,
        cultivation, skillEntries: loadoutCatalog.tables.skill_entry, includeObservedProperties: false,
      });
      const capturedPet = options.recoveredAbyssCasts.companions.find(row => row?.ownerCharacterId === characterId);
      cnPanelDetailSource.value = {
        baseline: options.baselinesByCharacter[characterId] && {
          ...options.baselinesByCharacter[characterId],
          capturedGrade: options.recoveredAbyssCasts.actors[characterId]?.grade,
        },
        petBaseline: { capturedOpeningPanel: capturedPet?.panel },
      };
    } catch {
      // Incomplete capture data stays unavailable in the locked view.
    }
    return;
  }
  if (petId == null) return;
  cnPanelDetailSource.value = { petBaseline: { notice: '正在加载奇波面板…' } };
  try {
    const {loadCnPlanningSourcePet}=await import('../data/cnPlanningSourceData');
    const source=await loadCnPlanningSourcePet(snapshotId,petId);
    if (current) cnPanelDetailSource.value = source.pet.id === petId && source.sourceSnapshotId === snapshotId
      ? { petBaseline: { source } }
      : { petBaseline: { notice: '当前奇波面板来源不足' } };
  } catch {
    if (current) cnPanelDetailSource.value = { petBaseline: { notice: '当前奇波面板来源不足' } };
  }
});

function openCnActorPanelDetail({ characterId }, opener) {
  if (!isPublicCnPlanning.value || !cnPlanningBaselinesByCharacter.value[characterId]) return;
  cnPanelDetailOpener.value = opener ?? document.activeElement;
  cnPanelDetailCharacterId.value = characterId;
  if (!cnPlanningLoadoutCatalog.value) void loadCnPlanningLoadoutCatalog();
}

function closeCnActorPanelDetail() {
  cnPanelDetailCharacterId.value = null;
  cnPanelDetailOpener.value = null;
}

const cnHandoffContext = computed(() => ({
  planning: cnPlanning.value,
  teamSlots: teamSlots.value,
  baseline: cnPlanningExecutionBaseline.value,
  baselinesByCharacter: cnPlanningBaselinesByCharacter.value,
  switches: cnPlanningSwitchPlan.value,
  ...cnCultivationPlanningOptions(),
  observationMs: timelineDurationMs.value,
}));
const cnHandoffContextKey = computed(() => JSON.stringify(cnHandoffContext.value));
const cnTimelineInputKey=computed(()=>JSON.stringify({...cnHandoffContext.value,
  actions:actionDrafts.value.map(a=>({id:a.id,type:a.type,skillId:a.skillId,actorCharacterId:a.actorCharacterId,targetCharacterId:a.targetCharacterId,startMs:a.startMs,chargeDurationMs:a.chargeDurationMs,normalInputMode:a.normalInputMode,source:a.timingSourceIdentity}))}));
function cnGestureReportContextKey(key) {
  return key ? JSON.parse(key).contextKey : '';
}
const cnTimelineReportContextKey = computed(() => {
  const key = cnTimelineReportKey.value;
  if (!key) return '';
  if (key.startsWith('drag:')) return cnGestureReportContextKey(key.slice(5));
  const { actions, ...context } = JSON.parse(key);
  return Array.isArray(actions) ? JSON.stringify(context) : '';
});
function cnHandoffActionsSignature(actions = []) {
  const semantic = (actions ?? [])
    .filter(a => a && !a.sourceTriggeredFragment && !a.derivedReadonly && !a.nativePetAi)
    .slice()
    .sort((a, b) => a.startMs - b.startMs || String(a.id).localeCompare(String(b.id)));
  return JSON.stringify(semantic.map(a => ({
    id: a.id,
    type: a.type ?? 'skill',
    skillId: a.skillId ?? null,
    actorCharacterId: a.actorCharacterId ?? null,
    targetCharacterId: a.targetCharacterId ?? null,
    startMs: a.startMs,
    chargeDurationMs: a.chargeDurationMs ?? null,
    normalInputMode: a.normalInputMode ?? null,
    source: a.timingSourceIdentity ?? null,
  })));
}
const CN_HANDOFF_INPUT_TYPES = Object.freeze({
  'normal-attack': 1,
  'charged-attack': 2,
  'star-skill': 3,
  ultimate: 4,
  dodge: 101,
  'perfect-parry': 209,
  'plunging-attack': 301,
});
const CN_HANDOFF_NUMERIC_INPUT_TYPES = new Set([1, 2, 3, 4, 101, 209, 301]);
const CN_NON_SIGNATURE_PET_KINDS = new Set(['pet-summon', 'pet-recall', 'joint-attack', 'star-combo']);
function cnHandoffGuideQualityRank(guide) {
  if (!guide) return 0;
  if (guide.status === 'verified' && Number.isFinite(guide.safe?.inputAtMs)) return 4;
  if (hasCnVerifiedEffectSafe(guide)) return 3.5;
  if (guide.status === 'verified') return 3.2;
  if (guide.status === 'blocked') return 3;
  if (guide.status === 'candidate' && Number.isFinite(guide.safe?.inputAtMs)) return 2.5;
  if (guide.status === 'candidate') return 2;
  return 1;
}
function upsertCnHandoffGuideByQuality(map, guide) {
  if (!guide?.prefixKey) return;
  const identity = JSON.stringify([guide.actorId, guide.actionId ?? null, guide.nextActionKey, guide.anchorMs ?? null]);
  const existing = map.get(identity);
  if (!existing || cnHandoffGuideQualityRank(guide) >= cnHandoffGuideQualityRank(existing)) {
    map.set(identity, guide);
  }
}
const cnActiveHandoffState = computed(() => {
  if (!isCnPlanning.value) return { guides: [], prefixKey: '', prefixKeys: [] };
  const currentKey = cnTimelineInputKey.value;
  const contextKey = cnHandoffContextKey.value;
  const reportGuides = cnTimelineReportKey.value === currentKey
    ? (cnTimelineReport.value?.handoffGuides ?? [])
    : [];
  const semantic = actionDrafts.value
    .filter(a => a && !a.sourceTriggeredFragment && !a.derivedReadonly && !a.nativePetAi)
    .slice()
    .sort((a, b) => a.startMs - b.startMs || String(a.id).localeCompare(String(b.id)));
  const buckets = cnVerifiedHandoffGuides.value.contextKey === contextKey
    ? cnVerifiedHandoffGuides.value.buckets
    : null;
  const byId = new Map();
  const validPrefixKeys = new Set();
  const addGuide = guide => {
    if (!guide?.prefixKey) return;
    validPrefixKeys.add(guide.prefixKey);
    upsertCnHandoffGuideByQuality(byId, guide);
  };
  if (buckets && semantic.length > 1) {
    for (let k = 1; k < semantic.length; k += 1) {
      const slice = semantic.slice(0, k);
      const bucket = buckets.get(cnHandoffActionsSignature(slice));
      if (!bucket?.guides?.length) continue;
      const tail = slice[k - 1];
      const tailId = tail.type === 'switch' ? null : tail.id;
      for (const guide of bucket.guides) {
        if ((guide.actionId ?? null) === tailId) addGuide(guide);
      }
    }
  }
  const fullBucket = buckets?.get(cnHandoffActionsSignature(semantic)) ?? null;
  for (const guide of [...reportGuides, ...(fullBucket?.guides ?? [])]) {
    addGuide(guide);
  }
  const guides = [...byId.values()];
  const fullPrefixKey = fullBucket?.prefixKey || reportGuides[0]?.prefixKey || '';
  return {
    guides,
    prefixKey: fullPrefixKey,
    prefixKeys: [...validPrefixKeys],
  };
});
const cnActiveHandoffGuides = computed(() => cnActiveHandoffState.value.guides);
const cnActiveHandoffPrefixKey = computed(() => cnActiveHandoffState.value.prefixKey);
const cnActiveHandoffPrefixKeys = computed(() => cnActiveHandoffState.value.prefixKeys);
const cnStaticHandoffHints = computed(() => {
  if (!isCnPlanning.value || cnTimelineReportKey.value !== cnTimelineInputKey.value) return [];
  return Array.isArray(cnTimelineReport.value?.staticHandoffHints)
    ? cnTimelineReport.value.staticHandoffHints
    : [];
});
function mergeCnVerifiedHandoffGuides(_legacyKey, incomingGuides = [], {
  contextKey = cnHandoffContextKey.value,
  actionsSig = cnHandoffActionsSignature(actionDrafts.value),
} = {}) {
  if (!contextKey || !actionsSig || !Array.isArray(incomingGuides) || !incomingGuides.length) return;
  const nextBuckets = cnVerifiedHandoffGuides.value.contextKey === contextKey
    ? new Map(cnVerifiedHandoffGuides.value.buckets)
    : new Map();
  const prevBucket = nextBuckets.get(actionsSig);
  if (prevBucket) nextBuckets.delete(actionsSig);
  const byId = new Map();
  let prefixKey = prevBucket?.prefixKey ?? '';
  for (const guide of [...(prevBucket?.guides ?? []), ...incomingGuides]) {
    if (!guide?.prefixKey) continue;
    prefixKey = guide.prefixKey;
    upsertCnHandoffGuideByQuality(byId, guide);
  }
  if (!byId.size) return;
  nextBuckets.set(actionsSig, { prefixKey, guides: markRaw([...byId.values()]) });
  while (nextBuckets.size > CN_HANDOFF_GUIDE_CACHE_LIMIT) {
    const oldestKey = nextBuckets.keys().next().value;
    if (oldestKey === undefined) break;
    nextBuckets.delete(oldestKey);
  }
  cnVerifiedHandoffGuides.value = { contextKey, buckets: markRaw(nextBuckets) };
}
function findCnHandoffPredecessor(actions, { actorId = null, beforeMs = null } = {}) {
  const semantic = (actions ?? [])
    .filter(action => !action.sourceTriggeredFragment && !action.derivedReadonly && !action.nativePetAi)
    .filter(action => beforeMs == null || action.startMs <= beforeMs)
    .sort((a, b) => a.startMs - b.startMs);
  const lastSwitch = semantic.findLastIndex(action => action.type === 'switch');
  const lastHero = semantic.slice(lastSwitch + 1).findLast(action => action.type === 'skill' || action.type == null);
  const resolvedActorId = actorId ?? (lastSwitch < 0
    ? (lastHero ? (lastHero.actorId ?? (lastHero.actorCharacterId != null ? `actor-${lastHero.actorCharacterId}` : null)) : null)
    : (semantic[lastSwitch].targetActorId ?? `actor-${semantic[lastSwitch].targetCharacterId}`));
  let predecessor = semantic.slice(lastSwitch + 1).findLast(action =>
    (action.type === 'skill' || action.type == null) &&
    (action.actorId ?? (action.actorCharacterId != null ? `actor-${action.actorCharacterId}` : null)) === resolvedActorId
  );
  if (!predecessor && lastSwitch >= 0 && resolvedActorId) {
    const sw = semantic[lastSwitch];
    predecessor = cnPlanningActions.value.find(action =>
      action &&
      action.sourceSwitchTriggerPhase === 'on-enter' &&
      action.sourceInputActionId === sw.id &&
      (action.actorId ?? (action.actorCharacterId != null ? `actor-${action.actorCharacterId}` : null)) === resolvedActorId
    ) ?? null;
  }
  return { actorId: resolvedActorId, actionId: predecessor?.id ?? null };
}
function buildCnHandoffQuery({
  actions = actionDrafts.value,
  type = 'skill',
  actionKind = null,
  inputType = null,
  skillId = null,
  actorCharacterId = null,
  targetCharacterId = null,
  petInstanceId = null,
  gesture = null,
  beforeMs = null,
} = {}) {
  if (!actions?.length) return null;
  if (type === 'switch') {
    const actorId = actorCharacterId != null
      ? `actor-${actorCharacterId}`
      : findCnHandoffPredecessor(actions, { beforeMs }).actorId;
    if (!actorId || targetCharacterId == null) return null;
    const { actionId } = findCnHandoffPredecessor(actions, { actorId, beforeMs });
    return {
      actorId,
      actionId,
      next: {
        actorId,
        inputType: 'switch',
        targetActorId: `actor-${targetCharacterId}`,
        gesture: 'command',
      },
    };
  }
  if (type === 'kiboEvent' || actionKind === 'pet-command') {
    if (actionKind && CN_NON_SIGNATURE_PET_KINDS.has(actionKind)) return null;
    if (actorCharacterId == null) return null;
    const actorId = `actor-${actorCharacterId}`;
    const petId = cnPlanningPetByCharacter.value[actorCharacterId]?.petId ?? null;
    const resolvedPetInstanceId = petInstanceId ?? (petId != null ? `pet:${actorId}:${petId}` : null);
    if (!resolvedPetInstanceId) return null;
    const { actionId } = findCnHandoffPredecessor(actions, { actorId, beforeMs });
    return {
      actorId,
      actionId,
      next: {
        actorId,
        inputType: 'pet',
        petInstanceId: resolvedPetInstanceId,
        gesture: 'command',
      },
    };
  }
  const resolvedInputType = CN_HANDOFF_INPUT_TYPES[actionKind] ??
    (Number.isInteger(inputType) && CN_HANDOFF_NUMERIC_INPUT_TYPES.has(inputType) ? inputType : null);
  const numericSkillId = Number(skillId);
  if (!resolvedInputType || actorCharacterId == null || !Number.isSafeInteger(numericSkillId)) return null;
  const actorId = `actor-${actorCharacterId}`;
  const { actionId } = findCnHandoffPredecessor(actions, { actorId, beforeMs });
  return {
    actorId,
    actionId,
    next: {
      actorId,
      inputType: resolvedInputType,
      skillId: numericSkillId,
      gesture: gesture ?? 'tap',
    },
  };
}
function formatCnHandoffBlockedReason(reasons = []) {
  const list = Array.isArray(reasons) ? reasons : [];
  if (list.includes('switch-target-unavailable')) return '当前无法切至目标角色，请检查队伍或换人状态。';
  if (list.includes('pet-instance-unavailable')) return '当前角色未出战可用奇波，无法插入奇波特技。';
  if (list.includes('native-pet-sp-or-cooldown')) return '当前观察窗内奇波能量不足或冷却未就绪，未写入奇波特技。';
  return '当前前缀下该动作暂无合法衔接时点，请调整前置动作或观察窗口。';
}
function matchCnHandoffGuideInList(guides, query, { referenceMs = null } = {}) {
  if (!guides?.length || !query?.next) return null;
  const { next } = query;
  const defaultGesture = next.inputType === 'switch' || next.inputType === 'pet' ? 'command' : 'tap';
  const expectedGesture = next.gesture ?? defaultGesture;
  const expectedHeldSinceMs = next.heldSinceMs ?? null;
  const matches = guides.filter(guide =>
    guide.actorId === query.actorId &&
    (guide.actionId ?? null) === (query.actionId ?? null) &&
    guide.next?.actorId === next.actorId &&
    guide.next?.inputType === next.inputType &&
    (next.inputType === 'switch'
      ? guide.next?.targetActorId === next.targetActorId
      : next.inputType === 'pet'
        ? next.petInstanceId != null && guide.next?.petInstanceId === next.petInstanceId
        : Number(guide.next?.skillId) === Number(next.skillId)) &&
    (guide.next?.gesture ?? defaultGesture) === expectedGesture &&
    (guide.next?.heldSinceMs ?? null) === expectedHeldSinceMs
  );
  if (!matches.length) return null;
  if (query.anchorMs !== undefined) {
    return matches.find(guide => (guide.anchorMs ?? null) === (query.anchorMs ?? null)) ?? null;
  }
  const unanchored = matches.find(guide => (guide.anchorMs ?? null) === null);
  if (unanchored) return unanchored;
  if (matches.length === 1) {
    const sole = matches[0];
    if (referenceMs != null && sole.anchorMs != null && referenceMs < sole.anchorMs) return null;
    return sole;
  }
  return null;
}
function isCnHandoffGuideSettled(guide) {
  if (!guide) return false;
  if (guide.skipVerification === true || guide.reason === 'unverified-derived-handoff' || guide.reasons?.includes('unverified-derived-handoff')) return true;
  if (guide.source === 'static-catalog') return true;
  if (guide.status === 'verified' && Number.isFinite(guide.safe?.inputAtMs)) return true;
  if (hasCnVerifiedEffectSafe(guide)) return true;
  if (guide.status === 'blocked') return true;
  if ((guide.next?.inputType === 'pet' || (guide.next?.inputType === 'switch' && guide.actionId == null)) &&
    guide.earliest?.evidence === 'replayed' && Number.isFinite(guide.earliest?.effectiveAtMs)) return true;
  return false;
}
function resolveCnStaticGuideForQuery(query, { actions = actionDrafts.value, referenceMs = null, cooldownMs = null } = {}) {
  if (!isPublicCnPlanning.value || !query?.next || !actions?.length) return null;
  const currentReport = cnTimelineReportKey.value === cnTimelineInputKey.value ? cnTimelineReport.value : null;
  return resolveCnStaticHandoffGuide({
    actions,
    projectedActions: cnPlanningActions.value,
    report: currentReport,
    baseline: cnPlanningExecutionBaseline.value,
    baselinesByCharacter: cnPlanningBaselinesByCharacter.value,
    sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
    handoffQuery: query,
    prefixKey: cnActiveHandoffPrefixKey.value || 'static-catalog',
    beforeMs: referenceMs,
    cooldownReadiness: currentReport?.cooldownReadiness,
    cooldownMs,
    observationMs: timelineDurationMs.value,
  });
}
function resolveCnPreferredHandoffGuide(query, { actions = actionDrafts.value, referenceMs = null, cooldownMs = null } = {}) {
  if (!query?.next) return null;
  const liveGuide = matchCnHandoffGuideInList(cnActiveHandoffGuides.value, query, { referenceMs });
  const staticGuide = cnHandoffGuideQualityRank(liveGuide) < 4
    ? resolveCnStaticGuideForQuery(query, { actions, referenceMs, cooldownMs })
    : null;
  if (staticGuide?.skipVerification) {
    if (!liveGuide) return staticGuide;
    return {
      ...liveGuide,
      status: 'candidate',
      reason: staticGuide.reason,
      reasons: [...new Set([...(liveGuide.reasons ?? []), ...(staticGuide.reasons ?? [])])],
      naturalStopMs: liveGuide.naturalStopMs ?? staticGuide.naturalStopMs,
      safe: null,
      skipVerification: true,
    };
  }
  return cnHandoffGuideQualityRank(staticGuide) > cnHandoffGuideQualityRank(liveGuide)
    ? staticGuide
    : (liveGuide ?? staticGuide);
}
function matchCnHandoffGuideForLibraryEntry(entry, targetLaneId, referenceMs) {
  if (!entry || !targetLaneId) return null;
  const lane = resolveWorkbenchTimelineLaneTarget(targetLaneId);
  if (!lane) return null;
  let query = null;
  if (entry.type === 'switch') {
    const foreground = cnSwitchSourceAt(referenceMs);
    query = buildCnHandoffQuery({
      actions: actionDrafts.value,
      type: 'switch',
      actorCharacterId: foreground,
      targetCharacterId: lane.characterId,
      beforeMs: referenceMs,
    });
  } else {
    const heroId = cnPlanningActiveHero.value?.characterId;
    if (entry.type === 'skill') {
      const foreground = cnSwitchSourceAt(referenceMs);
      if (foreground != null && Number(foreground) !== Number(heroId)) return null;
    }
    const heroAction = cnPlanningActiveHero.value?.actions?.find(action => Number(action.skillId) === Number(entry.skillId));
    query = buildCnHandoffQuery({
      actions: actionDrafts.value,
      type: entry.type,
      actionKind: heroAction?.actionKind,
      inputType: heroAction?.inputType,
      skillId: entry.skillId,
      actorCharacterId: heroId,
      beforeMs: referenceMs,
    });
  }
  if (!query) return null;
  return resolveCnPreferredHandoffGuide(query, { actions: actionDrafts.value, referenceMs });
}
function resolveActionLibraryEntryDropPosition(state, laneId, clientX, { altKey = false } = {}) {
  const rawStartMs = resolveActionLibraryEntryDropTime(laneId, clientX);
  if (!isCnPlanning.value || state?.kind !== 'entry' || !laneId) {
    return { startMs: rawStartMs, handoffGuide: null, handoffExtraPoints: [], handoffSnap: null };
  }
  const guide = matchCnHandoffGuideForLibraryEntry(state.entry, laneId, rawStartMs);
  const durationMs = Number(project.value.time.durationMs) || 0;
  const lane = resolveWorkbenchTimelineLaneTarget(laneId);
  const entry = state.entry;
  const sourceSnapshotId = cnPlanning.value.source?.sourceSnapshotId;
  const currentReport = cnTimelineReportKey.value === cnTimelineInputKey.value ? cnTimelineReport.value : null;
  let extraPoints = [];
  if (lane && durationMs > 0) {
    const dragType = entry?.type === 'switch'
      ? 'switch'
      : (entry?.type === 'kiboEvent' ? 'kiboEvent' : 'skill');
    const heroId = dragType === 'switch'
      ? cnSwitchSourceAt(rawStartMs)
      : (cnPlanningActiveHero.value?.characterId ?? lane.characterId);
    const actorId = heroId != null ? `actor-${heroId}` : (lane.actorId ?? null);
    const targetActorId = dragType === 'switch' && lane.characterId != null ? `actor-${lane.characterId}` : null;
    const heroAction = dragType === 'skill'
      ? cnPlanningActiveHero.value?.actions?.find(action => Number(action.skillId) === Number(entry?.skillId))
      : null;
    const cooldownPoints = resolveCnCooldownReadySnapPoints({
      cooldownBars: cnDisplayTimelineOverlays.value?.cooldownBars ?? [],
      actions: actionDrafts.value,
      actorId,
      skillId: entry?.skillId ?? null,
      actionKind: heroAction?.actionKind ?? (dragType === 'kiboEvent' ? 'pet-command' : null),
      type: dragType,
      petId: lane?.identity?.kiboId ?? null,
      durationMs,
      sourceSnapshotId,
    });
    const switchPoints = resolveCnActionSwitchSnapPoints({
      actions: actionDrafts.value,
      projectedActions: cnPlanningActions.value,
      report: currentReport,
      type: dragType,
      actorId,
      targetActorId,
      referenceMs: rawStartMs,
      durationMs,
      sourceSnapshotId,
      guide,
    });
    extraPoints = [...cooldownPoints, ...switchPoints];
  }
  if (!guide && !extraPoints.length) {
    return { startMs: rawStartMs, handoffGuide: null, handoffExtraPoints: [], handoffSnap: null };
  }
  const laneElement = workbenchRoot.value?.querySelector?.(
    `[data-testid="workbench-timeline-row"][data-lane-id="${laneId}"]`
  );
  const rect = laneElement?.getBoundingClientRect?.();
  if (!rect?.width || durationMs <= 0) {
    return { startMs: rawStartMs, handoffGuide: guide, handoffExtraPoints: extraPoints, handoffSnap: null };
  }
  const startPx = clampNumber(Number(clientX) - rect.left, 0, rect.width);
  const ruler = sanitizeCnHandoffRuler(
    projectCnHandoffRuler({
      guide,
      staticHints: cnStaticHandoffHints.value,
      extraPoints,
      timeToPx: ms => (ms / durationMs) * rect.width,
      minimumGapPx: 12,
    }),
    guide,
  );
  const snapped = snapCnHandoffRuler(ruler, startPx, { windowPx: 6, disabled: Boolean(altKey) });
  if (!snapped) {
    return { startMs: rawStartMs, handoffGuide: guide, handoffExtraPoints: extraPoints, handoffSnap: null };
  }
  return {
    startMs: clampNumber(snapped.inputAtMs, 0, Math.max(0, durationMs - CN_PLANNING_INPUT_STEP_MS)),
    handoffGuide: guide,
    handoffExtraPoints: extraPoints,
    handoffSnap: {
      kind: snapped.kind,
      label: formatCnHandoffPointLabel(snapped),
      inputAtMs: snapped.inputAtMs,
      warning: snapped.kind === 'earliest' ? '可能丢后端伤' : '',
    },
  };
}
const cnVisibleTimelineReview = computed(() => {
  if (!cnReviewEnabled.value || !isPublicCnPlanning.value) return null;
  if (cnRecoveredReplay.value) return cnRecoveredReview.value;
  return cnTimelineReportKey.value === cnTimelineInputKey.value ? cnTimelineReport.value?.timelineReview ?? null : null;
});
const cnTimelineReviewPresentation = computed(() => {
  const review = cnVisibleTimelineReview.value;
  if (!review) return null;
  if (cnRecoveredReplay.value) return { ...review, hits: review.hits.filter(row => cnCapturedLayers.value[row.kind]) };
  return cnTimelineReviewLayers.value.hits ? review : { ...review, hits: [] };
});
const cnTimelineReviewReadiness = computed(() => cnVisibleTimelineReview.value && cnTimelineReviewLayers.value.cooldowns ?
  { actions: [], cooldownWindows: cnVisibleTimelineReview.value.cooldownWindows } : undefined);
const cnTimelineReviewEntries = computed(() => cnTimelineReviewIds.value
  .map(id => cnVisibleTimelineReview.value?.details[id]).filter(Boolean));
const cnTimelineStatusText=computed(()=>{
  if (cnRecoveredReplay.value) return '按战报经过时间显示施放和停表。';
  if (cnStaticFirstPlanning.value) {
    if (cnFullReportError.value || cnTimelineStatus.value === 'blocked') {
      return `当前轴尚未通过：${cnFullReportError.value || cnTimelineError.value || cnPlanningCalculationSupport.value.issues.join('；')}`;
    }
    if (cnCalculationRunning.value || cnFullReportRefreshing.value) {
      return '正在执行核心完整结算，当前保持静态排轴可编辑。';
    }
    if (cnTimelineReportKey.value === cnTimelineInputKey.value && cnTimelineReport.value?.kind === 'cn-headless-result-report') {
      return cnPlanningCalculationSupport.value.genericCharacter
        ? '核心参考计算已完成；该角色机制仍在接入，尚未完成完整伤害/Buff/资源验收。'
        : '已按当前输入完成核心结算。';
    }
    if (cnTimelineReportKey.value === cnTimelineInputKey.value && cnTimelineReport.value?.kind === 'cn-edit-fast-report') {
      return '快算结果已就绪；完整战报与证据层待补算或点击「立即计算」核验。';
    }
    return actionDrafts.value.length
      ? '静态排轴已就绪，点击「立即计算」或开启自动重算获取完整伤害与曲线。'
      : '点击动作库追加动作，或直接拖入时间轴排轴。';
  }
  return cnTimelineStatus.value==='ready'?(cnPlanningCalculationSupport.value.genericCharacter?
    '参考占轴已更新；该角色机制仍在接入，尚未完成完整伤害/Buff/资源验收。':'主技能占轴已按当前核心更新；独立尾段另行结算。'):
    cnTimelineStatus.value==='running'?'正在更新实际占轴；灰色块为上次计算，尚未确认。':
    cnTimelineStatus.value==='blocked'?`当前轴尚未通过：${cnTimelineError.value||cnPlanningCalculationSupport.value.issues.join('；')}`:'插入动作后自动计算实际占轴。';
});
const CN_LANE_EQUIP_SLOT_DEFS = [
  { slotId: 1, shortLabel: '武', slotName: '武器' },
  { slotId: 2, shortLabel: '上', slotName: '上装' },
  { slotId: 3, shortLabel: '下', slotName: '下装' },
  { slotId: 4, shortLabel: '耳', slotName: '耳饰' },
  { slotId: 5, shortLabel: '戒', slotName: '戒指' },
];
const cnAbyssRoomsById = computed(()=>new Map(getCnAbyssRooms(cnPlanning.value.source?.sourceSnapshotId)
  .map(room => [Number(room.id), room])));
const cnTargetName = computed(() => {
  const enemy = cnPlanningCalculationSupport.value.targetEnemyPreset;
  return enemy ? `${enemy.name} · ${enemy.level} 级` : '配置敌人';
});
const cnEnemySummary = computed(() => {
  const enemy = cnPlanningCalculationSupport.value.targetEnemyPreset;
  const global = cnPlanningGlobalBaseline.value;
  const roomId = global.targetEnemyPreset?.abyssRoomId ?? enemy?.abyssRoomId ?? null;
  const room = roomId != null ? cnAbyssRoomsById.value.get(Number(roomId)) : null;
  const selectedAbyssBuffId = global.targetEnemyPreset?.selectedAbyssBuffId ?? enemy?.abyss?.selectedAbyssBuffId ?? null;
  const activeAbyssEnv =
    enemy?.abyss?.environment ??
    room?.environment ??
    (selectedAbyssBuffId != null
      ? (room?.selectableEnvironments ?? []).find(row => Number(row.id) === Number(selectedAbyssBuffId)) ?? null
      : null);
  const maxHp = enemy?.hpBars
    ? Math.trunc(enemy.totalHp)
    : (enemy?.stats?.maxHp ?? global.maxHp ?? null);
  const defense = enemy?.stats?.targetDefense ?? cnPlanningExecutionBaseline.value.targetDefense ?? 0;
  const toughness = enemy?.stats?.targetToughness ?? global.targetToughness ?? 10000;
  const abyssTag = room
    ? (activeAbyssEnv?.name ? `${room.name} · ${activeAbyssEnv.name}` : `${room.name}`)
    : (roomId != null ? '深渊环境' : '');
  return {
    name: enemy?.name || '常规固定木桩',
    level: enemy?.level ?? null,
    maxHp,
    defense,
    toughness,
    abyssTag,
  };
});
const cnLaneHeaderSummaries = computed(() => {
  const catalog = cnPlanningLoadoutCatalog.value;
  const soulsById = new Map((catalog?.tables?.soulessence ?? []).map(row => [Number(row.id), row]));
  const accById = new Map((catalog?.tables?.accessory ?? []).map(row => [Number(row.id), row]));
  const setById = new Map((catalog?.tables?.accessory_set ?? []).map(row => [Number(row.id), row]));
  return teamSlots.value.map((slot, slotIndex) => {
    const charId = slot.characterId != null ? Number(slot.characterId) : null;
    if (charId == null) {
      return {
        slotIndex,
        characterId: null,
        characterName: '',
        level: null,
        grade: null,
        initialEnergy: 0,
        maxEnergy: 100,
        specialResources: [],
        soulessence: null,
        equipmentSlots: [],
      };
    }
    const hero = cnPlanningSource.value.heroes?.find(h => Number(h.characterId) === charId) ?? null;
    const baseline = cnPlanningBaselinesByCharacter.value[charId] ?? cnPlanningGlobalBaseline.value;
    const sourceSnapshotId = cnPlanning.value.source?.sourceSnapshotId;
    const level = baseline.nativePanel
      ? Number(baseline.characterLevel ?? 50)
      : Number(baseline.referenceCharacterLevel ?? 50);
    const grade = Number(baseline.grade ?? 0);
    const allSpecialSpecs = getCnHeroSpecialResources(charId, sourceSnapshotId, { includeReadOnly: true })
      .filter(spec => spec.minimumGrade == null || grade >= Number(spec.minimumGrade));
    const editableSpecialSpecs = allSpecialSpecs.filter(spec => spec.editableInitial !== false);
    const normalizedSpecial = editableSpecialSpecs.length
      ? normalizeCnInitialSpecialResources(charId, baseline.initialSpecialResources, sourceSnapshotId)
      : {};
    const specialResources = allSpecialSpecs.map(spec => {
      const editableInitial = spec.editableInitial !== false;
      return {
        elementId: spec.elementId,
        name: spec.name,
        min: spec.min,
        capacity: spec.capacity,
        editableInitial,
        minimumGrade: spec.minimumGrade ?? null,
        initial: editableInitial ? (normalizedSpecial[spec.elementId] ?? spec.defaultInitial ?? spec.min ?? 0) : null,
      };
    });
    const initialEnergy = Number(baseline.initialEnergy ?? 0);
    const petSelection = cnPlanningPetByCharacter.value[charId];
    const pet = cnPlanningPets.value.find(row => row.id === petSelection?.petId);
    const maxPetSp = resolveCnPlanningPetMaxSp(pet, petSelection);
    const petEnergy = pet && Number.isFinite(maxPetSp) && maxPetSp > 0
      ? { petId: pet.id, petName: pet.name, initialSp: petSelection.initialSp ?? 0, maxSp: maxPetSp }
      : null;
    const soulId = baseline.soulessenceId ? Number(baseline.soulessenceId) : null;
    const soulRow = soulId != null ? soulsById.get(soulId) ?? null : null;
    const soulessence = soulId != null
      ? {
          id: soulId,
          name: soulRow?.displayName || '灵',
          rarity: soulRow?.rarity ?? null,
          level: baseline.soulessenceLevel ?? 1,
          grade: baseline.soulessenceGrade ?? 0,
        }
      : null;
    const selections = Array.isArray(baseline.nativeEquipment) ? baseline.nativeEquipment : [];
    const equipmentSlots = CN_LANE_EQUIP_SLOT_DEFS.map(def => {
      const sel = selections.find(entry => {
        const acc = accById.get(Number(entry?.id));
        if (acc) return Number(acc.type) === def.slotId;
        const explicitSlot = entry?.slotId ?? entry?.type;
        return explicitSlot != null && Number(explicitSlot) === def.slotId;
      });
      const acc = sel ? accById.get(Number(sel.id)) ?? null : null;
      return {
        slotId: def.slotId,
        shortLabel: def.shortLabel,
        slotName: def.slotName,
        equipped: Boolean(sel),
        itemName: acc?.displayName ?? (sel ? `${def.slotName} #${sel.id}` : ''),
        rarity: acc?.rarity ?? null,
        level: sel?.level ?? null,
        grade: sel?.grade ?? null,
        setName: acc?.setId ? (setById.get(acc.setId)?.displayName ?? '') : '',
      };
    });
    return {
      slotIndex,
      characterId: charId,
      characterName: hero?.name ?? '',
      level,
      grade,
      initialEnergy,
      maxEnergy: 100,
      specialResources,
      petEnergy,
      soulessence,
      equipmentSlots,
    };
  });
});
const cnTimelineStatusLabel = computed(() => {
  if (cnRecoveredReplay.value) return '实战轴';
  if (!cnPlanningActorSelected.value) return '点击轨道头像选择角色';
  if (!cnPlanningActions.value.length) return '点击追加 · 拖入定时';
  if (cnStaticFirstPlanning.value) {
    if (cnFullReportError.value || cnTimelineStatus.value === 'blocked') return '输入待修正';
    if (cnCalculationRunning.value || cnFullReportRefreshing.value) return '计算中';
    if (
      cnTimelineReportKey.value === cnTimelineInputKey.value &&
      cnTimelineReport.value?.kind === 'cn-headless-result-report'
    ) {
      return '已结算';
    }
    if (
      cnTimelineReportKey.value === cnTimelineInputKey.value &&
      cnTimelineReport.value?.kind === 'cn-edit-fast-report'
    ) {
      return '快算就绪';
    }
    return '静态就绪';
  }
  if (cnTimelineStatus.value === 'blocked') return '输入待修正';
  if (cnTimelineStatus.value === 'running') return '更新占轴中';
  return cnTimelineStatus.value === 'ready' ? '占轴已更新' : '占轴待确认';
});
const scenarioWorkspace = ref(
  cloneWorkbenchHistoryValue(initialDraft.scenarioWorkspace)
);
const runtimeSampleCaptures = ref([...initialDraft.runtimeSampleCaptures]);
const selectedActionId = ref(initialDraft.selectedActionId);
const selectedActionIds = ref(
  initialDraft.selectedActionId ? [initialDraft.selectedActionId] : []
);
const actionSelectionAnchorId = ref(initialDraft.selectedActionId);
const selectedActionRelationId = ref('');
const selectedActionEffectRelationId = ref('');
const selectedCycleBoundaryId = ref('');
const selectedCycleSectionId = ref('');
const selectedEffectIntervalId = ref('');
const selectedEffectEventId = ref('');
const boxSelectionMode = ref(false);
const actionClipboard = ref(null);
const actionContextMenu = ref(createClosedActionContextMenu());
const selectedStateCurvePointId = ref('');
const timelineCursorFrameIndex = ref(0);
const timelinePlaybackRunning = ref(false);
const timelinePlaybackRate = ref(1);
const timelinePlaybackRangeMode = ref('axis');
let timelinePlaybackAnimationFrameId = null;
let timelinePlaybackLastTimestamp = null;
let timelinePlaybackFrameRemainder = 0;
const stateCurveFocusMode = ref('all');
const stateCurveLayerFilters = ref({ ...DEFAULT_STATE_CURVE_LAYER_FILTERS });
const stateCurveTrackFilters = ref({});
const calculatorDiagnosticScope = ref('');
const calculatorDiagnosticFocus = ref({ scope: '', sequence: 0 });
const runtimeLogFocus = ref({ source: '', statePointId: '', sequence: 0 });
const runtimeReviewActiveTab = ref('resource');
const runtimeReviewTabs = Object.freeze([
  { key: 'resource', label: '资源', icon: TrendCharts },
  { key: 'event', label: '日志', icon: Document },
  { key: 'effect', label: '效果', icon: Refresh },
]);
const actionLibraryCharacterId = ref(initialDraft.selection.characterId);
const selectedTimelineIdentity = ref(null);
const loadoutPickerRequest = ref(null);
const loadoutDetailCatalog = ref(getWorkbenchLoadoutDetailCatalogSnapshot());
const dismissedSideInspectorKey = ref('');
const sideInspectorActivePanel = ref('');
const draftStatus = ref('未保存草稿');
const projectShareUrl = ref('');
const presetDialogVisible = ref(false);
const machineAxisDialogVisible = ref(false);
const machineAxisDialogStatus = ref('');
const machineAxisImportDiagnostics = ref([]);
const machineAxisImportSession = shallowRef(null);
const workbenchPresets = ref([]);
const workbenchTimelineFragments = ref([]);
const workbenchTimelineFragmentViews = computed(() =>
  workbenchTimelineFragments.value.map(fragment => ({
    ...fragment,
    compatibility: evaluateWorkbenchTimelineFragmentCompatibility(fragment, {
      teamSlots: teamSlots.value,
      actorConfigs: actorConfigs.value,
      kiboActionsById: kiboActionCatalogLoaded.value
        ? kiboActionsById.value
        : null,
    }),
  }))
);
const comparisonDialogVisible = ref(false);
const comparisonBaselineDraft = ref(null);
const comparisonBaselineSource = ref(null);
const comparisonWindowId = ref('full-axis');
const analysisReportDialogVisible = ref(false);
const importedAnalysisReport = ref(null);
const cnCombatReport=shallowRef(null);
const cnLabButton=ref(null),cnLabStarted=ref(false),cnLabOpen=ref(false),cnLabOpenLog=ref(false);
const cnAutoSearchButton = ref(null);
const cnAutoSearchSession = shallowRef(null);
const cnScoreWindowMs=ref(null);
const cnClockBasis = ref('elapsed');
const cnOpenRecoveredClockCaptureId = ref(null);
const cnShowingRecoveredClockReport = computed(() => !cnCombatReport.value &&
  cnOpenRecoveredClockCaptureId.value === cnRecoveredReplay.value?.captureId && Boolean(cnRecoveredClockReport.value));
const cnActiveCombatReport = computed(() => cnShowingRecoveredClockReport.value ? cnRecoveredClockReport.value : cnCombatReport.value);
const cnReportRecomputed=ref(false);
const cnReportInputOrigin=ref('导入输入');
const cnCalculationRunning=ref(false);
let cnCalculationJob=null,cnCalculationSequence=0,workbenchFileImportSequence=0;
const cnFullReportError = ref('');
const cnCombatReportKey = ref('');
const cnCombatReportSessionId = ref(0);
const cnDragLiveFrame = shallowRef(null);
const cnDragLiveBridgeFrame = shallowRef(null);
const cnDragLiveBridgeKey = ref('');
const cnGestureEpoch = ref(0);
const cnHitUpgradeLoading = ref(false);
let cnDragLiveIndexCache = null;
let cnDragLiveRafId = null;
let cnDragLiveRafUsesTimeout = false;
let cnDragLivePendingPayload = null;
const cnFullResultReport = computed(() =>
  cnTimelineReportKey.value === cnTimelineInputKey.value &&
  isCnFormalPlanningReport(cnTimelineReport.value)
    ? cnTimelineReport.value
    : null
);
const cnFullReportViewState = computed(() =>
  resolveCnFullReportViewState({
    inputKey: cnTimelineInputKey.value,
    report: cnTimelineReport.value,
    reportKey: cnTimelineReportKey.value,
    editOverlay: cnCompactWorkbench.value && !cnRecoveredReplay.value ? cnEditOverlay.value : null,
    editOverlayKey: cnCompactWorkbench.value && !cnRecoveredReplay.value ? cnEditOverlayKey.value : '',
    editOverlayError: cnEditOverlayError.value,
    timelineStatus: cnTimelineStatus.value,
    supportSupported: cnPlanningCalculationSupport.value.supported,
    fullReportError: cnFullReportError.value,
    calculationRunning: cnCalculationRunning.value,
    fullReportRefreshing: cnFullReportRefreshing.value,
    actionCount: actionDrafts.value.length,
    recoveredReplay: cnRecoveredReplay.value,
    critMode: cnCritMode.value,
    critSeed: cnCritSeed.value,
  })
);
const cnDisplayFullReport = computed(() => cnFullReportViewState.value.displayReport);
const cnActiveEditOverlay = computed(() =>
  cnCompactWorkbench.value && !cnRecoveredReplay.value && cnFullReportViewState.value.status === 'partial'
    ? cnFullReportViewState.value.editOverlay
    : null
);
const cnActiveDragVisualFrame = computed(() => {
  if (!cnCompactWorkbench.value || cnRecoveredReplay.value) return null;
  if (cnDragLiveFrame.value?.kind === 'cn-drag-live-frame') return cnDragLiveFrame.value;
  if (
    cnDragLiveBridgeFrame.value?.kind === 'cn-drag-live-frame' &&
    cnDragLiveBridgeKey.value === cnTimelineInputKey.value &&
    cnAutoCalc.value &&
    !cnFullReportError.value
  ) {
    return cnDragLiveBridgeFrame.value;
  }
  return null;
});
const cnDragLiveActive = computed(() =>
  Boolean(cnCompactWorkbench.value && !cnRecoveredReplay.value && cnDragLiveFrame.value?.kind === 'cn-drag-live-frame')
);
const cnActionDiagnosticsById = computed(() => {
  if (cnActiveDragVisualFrame.value) {
    return buildCnActionDiagnosticsMap({ diagnostics: cnActiveDragVisualFrame.value.diagnostics });
  }
  return buildCnActionDiagnosticsMap(cnActiveEditOverlay.value);
});
const cnPreservedStaleReport = computed(() => {
  const state = cnFullReportViewState.value;
  const isStaleOrPreviewing =
    state.status === 'stale' ||
    (state.status === 'loading' && !cnCalculationRunning.value && !cnFullReportRefreshing.value);
  if (!isStaleOrPreviewing || state.blocked || state.errorMessage || cnRecoveredReplay.value) {
    return null;
  }
  const currentCritKey = `${cnCritMode.value}:${cnCritSeed.value}`;
  if (!cnLastFullResultReport.value || cnLastFullResultCritKey.value !== currentCritKey) {
    return null;
  }
  return cnLastFullResultReport.value;
});
const cnRetainedDisplayReport = computed(() => {
  if (!cnCompactWorkbench.value || cnRecoveredReplay.value) return null;
  const state = cnFullReportViewState.value;
  if (state.blocked || state.errorMessage || state.status === 'empty' || state.status === 'partial' || actionDrafts.value.length === 0) {
    return null;
  }
  if (state.status !== 'stale' && state.status !== 'loading') return null;
  if (!cnLastFullResultReport.value) return null;
  const activeCalc = cnCalculationRunning.value || cnFullReportRefreshing.value;
  if (!activeCalc) {
    const currentCritKey = `${cnCritMode.value}:${cnCritSeed.value}`;
    if (cnLastFullResultCritKey.value !== currentCritKey) return null;
  }
  return cnLastFullResultReport.value;
});
const cnSettledDisplayReport = shallowRef(null);
const cnEditOverlayContextSignature = computed(() =>
  `${scenarioWorkspace.value.activeScenarioId}:${cnHandoffContextKey.value}`
);
const cnRetainedEditOverlay = computed(() => {
  if (!cnCompactWorkbench.value || cnRecoveredReplay.value) return null;
  if (cnActiveEditOverlay.value) return null;
  if (cnSettledDisplayReport.value) return null;
  const state = cnFullReportViewState.value;
  if (state.blocked || state.errorMessage || state.status === 'empty' || actionDrafts.value.length === 0) {
    return null;
  }
  if (state.status !== 'stale' && state.status !== 'loading') return null;
  if (cnEditOverlay.value?.kind !== 'cn-edit-overlay') return null;
  if (!cnEditOverlayContextKey.value || cnEditOverlayContextKey.value !== cnEditOverlayContextSignature.value) {
    return null;
  }
  return cnEditOverlay.value;
});
const cnVisualEditOverlay = computed(() => {
  if (!cnCompactWorkbench.value || cnRecoveredReplay.value) return null;
  return cnActiveEditOverlay.value ?? cnRetainedEditOverlay.value ?? null;
});
const cnPartialFormalLock = computed(() => Boolean(cnVisualEditOverlay.value));
const cnFormalEntryLocked = computed(() =>
  Boolean(
    cnPartialFormalLock.value ||
    cnDragLiveActive.value ||
    cnMovePreview.value?.active ||
    actionLibraryTimelineEntryDrag.value?.active
  )
);
const cnTimelineClockTrace = computed(() => cnRecoveredReplay.value
  ? cnRecoveredLog.value?.clockTrace ?? null
  : (cnActiveDragVisualFrame.value?.clockTrace ?? cnDisplayFullReport.value?.clockTrace ?? cnVisualEditOverlay.value?.clockTrace ?? cnSettledDisplayReport.value?.clockTrace ?? null));
const cnTimelineFirstLethal = computed(() => {
  const report = cnRecoveredReplay.value
    ? cnRecoveredLog.value
    : (cnDisplayFullReport.value ?? cnSettledDisplayReport.value ?? null);
  if (!report) return null;
  const elapsedLethal = report.metricsByBasis?.elapsed?.firstLethal ?? null;
  if (elapsedLethal && Number.isFinite(elapsedLethal.elapsedMs)) return elapsedLethal;
  const ks = report.fixedBossMetrics?.multiBarKill ?? report.fixedBossMetrics?.singleBarKill;
  const fallbackMs = ks?.status === 'killed' ? ks.firstLethal?.timeMs : null;
  return Number.isFinite(fallbackMs) ? { elapsedMs: fallbackMs, campaignMs: null } : null;
});
const cnTimelineClockSkillNames = computed(() => cnRecoveredReplay.value
  ? Object.fromEntries(cnRecoveredLog.value?.skillNames ?? [])
  : (cnDisplayFullReport.value?.planningAdapter?.inputSkillNames ?? cnSettledDisplayReport.value?.planningAdapter?.inputSkillNames ?? null));
const cnBaselineResourceCurves = computed(() =>
  cnCompactWorkbench.value
    ? createCnBaselineResourceCurves({
        durationMs: timelineDurationMs.value,
        targetToughness: cnEnemySummary.value.toughness,
        actors: cnPlanningActors.value,
        baselinesByCharacter: cnPlanningBaselinesByCharacter.value,
        globalBaseline: cnPlanningGlobalBaseline.value,
        laneHeaders: cnLaneHeaderSummaries.value,
      })
    : null,
);
const cnDisplayTimelineOverlays = computed(() =>
  cnCompactWorkbench.value
    ? (cnActiveDragVisualFrame.value?.timelineOverlays ?? cnVisualEditOverlay.value?.timelineOverlays ?? cnSettledDisplayReport.value?.timelineOverlays ?? EMPTY_CN_TIMELINE_OVERLAYS)
    : null,
);
const cnDisplayStanceWindows = computed(() =>
  cnCompactWorkbench.value
    ? (cnActiveDragVisualFrame.value?.stanceWindows ?? cnVisualEditOverlay.value?.stanceWindows ?? cnSettledDisplayReport.value?.stanceWindows ?? [])
    : [],
);
const cnCurrentSpecialResourceReport = computed(() => {
  if (cnRecoveredReplay.value) return cnRecoveredLog.value ?? null;
  if (Array.isArray(cnActiveDragVisualFrame.value?.specialResources) && cnActiveDragVisualFrame.value.specialResources.length > 0) {
    return {
      specialResources: cnActiveDragVisualFrame.value.specialResources,
      observationEndMs: cnActiveDragVisualFrame.value.resourceCurves?.durationMs ?? timelineDurationMs.value,
    };
  }
  if (cnDisplayFullReport.value?.specialResources) return cnDisplayFullReport.value;
  if (Array.isArray(cnVisualEditOverlay.value?.specialResources) && cnVisualEditOverlay.value.specialResources.length > 0) {
    return cnVisualEditOverlay.value;
  }
  if (
    cnTimelineReportKey.value === cnTimelineInputKey.value &&
    Array.isArray(cnTimelineReport.value?.specialResources) &&
    cnTimelineReport.value.specialResources.length > 0
  ) {
    return cnTimelineReport.value;
  }
  return null;
});
const cnDisplaySpecialResourceState = computed(() => {
  if (!cnCompactWorkbench.value) return { curves: [], isBaseline: true };
  const currentReport = cnCurrentSpecialResourceReport.value;
  if (currentReport) {
    const projected = projectCnSpecialResourceCurves(currentReport);
    if (projected.length > 0) {
      return { curves: projected, isBaseline: false };
    }
  }
  const baselineCurves = createCnBaselineSpecialResourceCurves({
    durationMs: timelineDurationMs.value,
    actors: cnPlanningActors.value,
    baselinesByCharacter: cnPlanningBaselinesByCharacter.value,
    globalBaseline: cnPlanningGlobalBaseline.value,
    sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
  });
  return { curves: baselineCurves, isBaseline: true };
});
const cnDisplayResourceCurves = computed(() =>
  cnCompactWorkbench.value
    ? (cnActiveDragVisualFrame.value?.resourceCurves ?? cnVisualEditOverlay.value?.resourceCurves ?? cnSettledDisplayReport.value?.resourceCurves ?? cnBaselineResourceCurves.value)
    : null,
);
const cnShowingStaleReport = computed(() => {
  if (!cnCompactWorkbench.value || cnRecoveredReplay.value) return false;
  if (cnActiveEditOverlay.value) return false;
  if (!cnSettledDisplayReport.value) return false;
  return !cnDisplayFullReport.value || Boolean(cnFullReportViewState.value.stale);
});
const cnCurvesStatus = computed(() => {
  if (!cnCompactWorkbench.value) return 'ready';
  if (cnDragLiveActive.value) return 'live-preview';
  if (cnCalculationRunning.value || cnFullReportRefreshing.value) {
    return (cnSettledDisplayReport.value || cnVisualEditOverlay.value || cnActiveDragVisualFrame.value) ? 'updating' : 'calculating';
  }
  if (cnActiveEditOverlay.value) {
    return cnActiveEditOverlay.value.resourceCurves ? 'ready' : 'pending';
  }
  if (cnRetainedEditOverlay.value) {
    return cnRetainedEditOverlay.value.resourceCurves ? 'stale' : 'pending';
  }
  if (cnActiveDragVisualFrame.value) return 'live-preview';
  if (!cnSettledDisplayReport.value) return 'pending';
  if (cnShowingStaleReport.value) return 'stale';
  return 'ready';
});
const cnReportRevisionEpoch = ref(1);
let cnReportRevisionSeq = 0;
const cnReportRevisionByObject = new WeakMap();
function resolveCnReportRevision(report, epoch) {
  if (!report || typeof report !== 'object') return `empty-${epoch}`;
  let record = cnReportRevisionByObject.get(report);
  if (!record || record.epoch !== epoch) {
    record = { epoch, id: `cn-rep-${++cnReportRevisionSeq}` };
    cnReportRevisionByObject.set(report, record);
  }
  return record.id;
}
const cnSettledDisplayReportRevision = computed(() =>
  resolveCnReportRevision(cnSettledDisplayReport.value, cnReportRevisionEpoch.value),
);
const cnActiveCombatReportRevision = computed(() =>
  resolveCnReportRevision(cnActiveCombatReport.value, cnReportRevisionEpoch.value),
);
const cnHitOriginGraphSession = ref(null);
const cnHitOriginGraphCanLocate = computed(() => {
  const s = cnHitOriginGraphSession.value;
  if (!s) return false;
  if (cnShowingStaleReport.value) return false;
  if (!cnSettledDisplayReport.value) return false;
  return s.report === cnSettledDisplayReport.value && s.reportRevision === cnSettledDisplayReportRevision.value;
});
const cnHitOriginGraphLocateDisabledReason = computed(() => {
  if (cnShowingStaleReport.value) return '轴已改动（旧结果 · 待重算），请先重新计算再定位时间轴对象';
  if (cnHitOriginGraphSession.value?.report !== cnSettledDisplayReport.value) {
    return '当前查看的是独立导入或历史报告，不可跨项目跳转时间轴，可复制 ID 核对';
  }
  return '当前对象在时间轴中无唯一可定位项';
});
function openCnHitOriginGraph(payload = {}) {
  const origin = payload.origin === 'report' ? 'report' : 'panel';
  if (origin === 'panel' && cnFormalEntryLocked.value) return;
  const report = origin === 'report'
    ? (cnActiveCombatReport.value ?? cnSettledDisplayReport.value)
    : (cnSettledDisplayReport.value ?? cnActiveCombatReport.value);
  if (!report || !payload.selection?.hitKey) return;
  if (origin === 'panel' && report.kind === 'cn-edit-fast-report') {
    void upgradeCnEditFastAndOpenGraph(payload);
    return;
  }
  const reportRevision = origin === 'report'
    ? cnActiveCombatReportRevision.value
    : cnSettledDisplayReportRevision.value;
  const selection = {
    reportRevision,
    trackKey: payload.selection.trackKey ?? 'enemyHpDamage',
    hitKey: payload.selection.hitKey,
    targetId: payload.selection.targetId ?? null,
    snapshotIndex: payload.selection.snapshotIndex ?? null,
  };
  cnHitOriginGraphSession.value = {
    report,
    reportRevision,
    selection,
    origin,
    opener: payload.opener ?? null,
    nodeId: payload.nodeId ?? null,
  };
}

function parseEditFastHitKeyMeta(hitKey) {
  if (typeof hitKey !== 'string') return null;
  const match = /^edit-fast-hit:(\d+):([^:]*):(\d+(?:\.\d+)?)$/u.exec(hitKey);
  if (!match) return null;
  return {
    markerOrdinal: Number(match[1]),
    actionId: match[2] && match[2] !== 'auto' ? match[2] : null,
    timeMs: Number(match[3]),
  };
}

function matchFormalHitFromEditFastFocus(focusData, formalHits, formalReport = null) {
  if (!Array.isArray(formalHits) || !formalHits.length) return null;
  const parsedKey = parseEditFastHitKeyMeta(focusData?.hitKey ?? focusData?.selection?.hitKey);
  const targetActionId = focusData?.actionId ?? focusData?.selection?.actionId ?? parsedKey?.actionId ?? null;
  const rawTimeMs = focusData?.timeMs ?? focusData?.selection?.timeMs ?? parsedKey?.timeMs;
  const targetTimeMs = rawTimeMs != null && Number.isFinite(Number(rawTimeMs)) ? Number(rawTimeMs) : null;
  const targetActorId = focusData?.actorId ?? focusData?.selection?.actorId ?? null;
  const targetTargetId = focusData?.targetId ?? focusData?.selection?.targetId ?? null;
  const rawMarkerOrdinal = focusData?.markerOrdinal ?? focusData?.selection?.markerOrdinal ?? parsedKey?.markerOrdinal;
  const targetMarkerOrdinal = rawMarkerOrdinal != null && Number.isSafeInteger(Number(rawMarkerOrdinal))
    ? Number(rawMarkerOrdinal)
    : null;
  const rawActionOrdinal = focusData?.actionHitOrdinal ?? focusData?.selection?.actionHitOrdinal;
  const targetActionOrdinal = rawActionOrdinal != null && Number.isSafeInteger(Number(rawActionOrdinal)) && Number(rawActionOrdinal) > 0
    ? Number(rawActionOrdinal)
    : null;
  const rawSameTimeOrdinal = focusData?.sameTimeOrdinal ?? focusData?.selection?.sameTimeOrdinal;
  const targetSameTimeOrdinal = rawSameTimeOrdinal != null && Number.isSafeInteger(Number(rawSameTimeOrdinal)) && Number(rawSameTimeOrdinal) >= 0
    ? Number(rawSameTimeOrdinal)
    : null;

  const matchesConsistentFields = row => {
    if (!row) return false;
    if (targetTimeMs != null && (!Number.isFinite(row.timeMs) || Math.abs(row.timeMs - targetTimeMs) > 1)) return false;
    if (targetActionId != null && row.actionId != null && row.actionId !== targetActionId) return false;
    if (targetActorId != null && row.actorId != null && row.actorId !== targetActorId) return false;
    if (targetTargetId != null && row.targetId != null && row.targetId !== targetTargetId) return false;
    return true;
  };

  // Canonical emission order: sort formal hits by snapshotIndex ascending so indices align 1:1 with edit-fast hitMarkers.
  const orderedFormalHits = formalHits.slice().sort((a, b) => {
    const sa = Number.isSafeInteger(a.snapshotIndex) ? a.snapshotIndex : Number.MAX_SAFE_INTEGER;
    const sb = Number.isSafeInteger(b.snapshotIndex) ? b.snapshotIndex : Number.MAX_SAFE_INTEGER;
    return sa - sb || a.timeMs - b.timeMs;
  });

  // 1) Authoritative 1:1 enemyHpDamage snapshot ordinal check against formalReport.snapshots
  if (targetMarkerOrdinal != null && targetMarkerOrdinal >= 0) {
    const formalHpSnapshots = [];
    const allSnaps = Array.isArray(formalReport?.snapshots) ? formalReport.snapshots : [];
    for (let i = 0; i < allSnaps.length; i++) {
      if (allSnaps[i]?.trackKey === 'enemyHpDamage') {
        formalHpSnapshots.push({ snapshot: allSnaps[i], snapshotIndex: i });
      }
    }
    const snapEntry = formalHpSnapshots[targetMarkerOrdinal] ?? null;
    if (snapEntry) {
      const snap = snapEntry.snapshot;
      const snapTargetId = snap.targetId ?? snap.targetEnemyId ?? null;
      const snapTimeOk = targetTimeMs == null || (Number.isFinite(snap.timeMs) && Math.abs(snap.timeMs - targetTimeMs) <= 1);
      const snapActionOk = targetActionId == null || snap.actionId == null || snap.actionId === targetActionId;
      const snapTargetOk = targetTargetId == null || snapTargetId == null || snapTargetId === targetTargetId;
      if (snapTimeOk && snapActionOk && snapTargetOk) {
        const matchedRow =
          orderedFormalHits.find(h => h.snapshotIndex === snapEntry.snapshotIndex) ??
          (snap.hitKey ? orderedFormalHits.find(h => h.hitKey === snap.hitKey) : null);
        if (matchedRow && matchesConsistentFields(matchedRow)) {
          return matchedRow;
        }
      }
    }
  }

  // 2) Filter formal hits by all available consistent fields (never fall back to arbitrary first hit!)
  const candidates = orderedFormalHits.filter(matchesConsistentFields);
  if (candidates.length === 1) {
    return candidates[0];
  }
  if (candidates.length > 1) {
    // Disambiguate same-frame / multi-hit candidates using exact verified ordinals
    if (targetSameTimeOrdinal != null && targetSameTimeOrdinal < candidates.length) {
      return candidates[targetSameTimeOrdinal];
    }
    if (targetActionId != null && targetActionOrdinal != null) {
      const sameActionOrdered = orderedFormalHits.filter(h => h.actionId === targetActionId);
      const byActionOrd = sameActionOrdered[targetActionOrdinal - 1] ?? null;
      if (byActionOrd && matchesConsistentFields(byActionOrd)) {
        return byActionOrd;
      }
    }
    if (targetMarkerOrdinal != null && orderedFormalHits[targetMarkerOrdinal] && matchesConsistentFields(orderedFormalHits[targetMarkerOrdinal])) {
      return orderedFormalHits[targetMarkerOrdinal];
    }
    // Ambiguous same-frame match with no distinguishing ordinal: return null rather than picking the wrong hit!
    return null;
  }

  return null;
}

async function upgradeCnEditFastForFocusHit(focusItem) {
  const inputKeyAtStart = cnTimelineInputKey.value;
  const epochAtStart = cnGestureEpoch.value;
  const requestedId = focusItem?.id;
  cnHitUpgradeLoading.value = true;
  try {
    const ok = await runCnPlanningCalculation({
      openReport: false,
      quiet: true,
      policy: 'strict',
      resultMode: 'full',
      verifyCanonicalHashes: true,
    });
    if (!ok) return;
    if (inputKeyAtStart !== cnTimelineInputKey.value || epochAtStart !== cnGestureEpoch.value) return;
    if (cnFocusItem.value?.kind !== 'hit' || cnFocusItem.value.id !== requestedId) return;
    const formalReport = cnFullResultReport.value ?? cnSettledDisplayReport.value;
    if (!isCnFormalPlanningReport(formalReport)) return;
    const formalHits = projectCnDefaultTimelineHits({
      report: formalReport,
      actors: cnPlanningActors.value,
      actions: cnPlanningActions.value,
      pets: cnPlanningPets.value,
      reportRevision: cnSettledDisplayReportRevision.value,
    });
    const matched = matchFormalHitFromEditFastFocus(focusItem.data, formalHits, formalReport);
    if (!matched) {
      const parentActionId = focusItem.data?.actionId ?? null;
      const notice = '完整核验已完成，该同帧命中存在多项候选，请在时间轴或动作详情中重新点选具体段次。';
      draftStatus.value = notice;
      showCnPlanningActionNotice(notice);
      if (parentActionId) {
        cnFocusItem.value = { kind: 'action', id: parentActionId };
      } else {
        cnFocusItem.value = null;
      }
      return;
    }
    cnFocusItem.value = {
      kind: 'hit',
      id: matched.hitKey,
      data: {
        ...matched,
        hitKeys: [matched.hitKey],
        selections: matched.selection ? [matched.selection] : [],
      },
    };
  } finally {
    cnHitUpgradeLoading.value = false;
  }
}

async function upgradeCnEditFastAndOpenGraph(payload) {
  const inputKeyAtStart = cnTimelineInputKey.value;
  const epochAtStart = cnGestureEpoch.value;
  cnHitUpgradeLoading.value = true;
  try {
    const ok = await runCnPlanningCalculation({
      openReport: false,
      quiet: true,
      policy: 'strict',
      resultMode: 'full',
      verifyCanonicalHashes: true,
    });
    if (!ok) return;
    if (inputKeyAtStart !== cnTimelineInputKey.value || epochAtStart !== cnGestureEpoch.value) return;
    const formalReport = cnFullResultReport.value ?? cnSettledDisplayReport.value;
    if (!isCnFormalPlanningReport(formalReport)) return;
    const formalHits = projectCnDefaultTimelineHits({
      report: formalReport,
      actors: cnPlanningActors.value,
      actions: cnPlanningActions.value,
      pets: cnPlanningPets.value,
      reportRevision: cnSettledDisplayReportRevision.value,
    });
    const candidateMeta = {
      ...(payload.selection ?? {}),
      ...(payload.candidate ?? {}),
      selection: payload.selection ?? null,
    };
    const matched = matchFormalHitFromEditFastFocus(candidateMeta, formalHits, formalReport);
    if (!matched?.selection?.hitKey) {
      const notice = '完整核验已完成，该同帧命中存在多项候选，请重新点选具体段次后再查看伤害来源图。';
      draftStatus.value = notice;
      showCnPlanningActionNotice(notice);
      return;
    }
    openCnHitOriginGraph({
      ...payload,
      selection: matched.selection,
    });
  } finally {
    cnHitUpgradeLoading.value = false;
  }
}
function closeCnHitOriginGraph() {
  cnHitOriginGraphSession.value = null;
}
function resolveCnHitOriginLocateTarget(locator) {
  // Touch reactive layer/action/report state so CnHitOriginGraphDialog updates whenever visibility changes
  const layers = cnOverlayLayers.value;
  void layers?.buffs;
  void layers?.marks;
  void layers?.internalBuffs;
  void cnPlanningActions.value;
  void cnSettledDisplayReport.value;

  if (!locator || !locator.id) {
    return { canLocate: false, reason: '无对应可定位对象' };
  }
  if (!cnHitOriginGraphCanLocate.value) {
    return { canLocate: false, reason: cnHitOriginGraphLocateDisabledReason.value };
  }
  if (locator.reportRevision !== cnSettledDisplayReportRevision.value) {
    return { canLocate: false, reason: cnHitOriginGraphLocateDisabledReason.value };
  }
  const grid = cnTimelineGrid.value;
  if (typeof grid?.resolveVisibleLocateTarget === 'function') {
    return grid.resolveVisibleLocateTarget(locator);
  }
  return { canLocate: false, reason: '当前时间轴不可见，仅支持回看与复制 ID' };
}

async function handleCnHitOriginLocateSource(locator) {
  const verified = resolveCnHitOriginLocateTarget(locator);
  if (!verified.canLocate) return;

  if (verified.kind === 'action' && verified.action) {
    closeCnHitOriginGraph();
    if (cnActiveCombatReport.value) closeCnCombatReport();
    selectAction({ actionId: verified.action.id, mode: 'replace' });
    if (cnInspectorMode.value === 'review') closeCnInspector({ restoreFocus: false });
    // Wait two ticks so useCnLoadoutModalFocus unmount cleanup runs first, then focus the actual timeline target
    await nextTick();
    await nextTick();
    await cnTimelineGrid.value?.revealLocatedTimelineTarget?.(locator);
    return;
  }

  if (verified.kind === 'buff' && verified.bar) {
    closeCnHitOriginGraph();
    if (cnActiveCombatReport.value) closeCnCombatReport();
    selectCnFocusItem({ kind: 'buff', id: verified.bar.id, data: verified.bar });
    await nextTick();
    await nextTick();
    await cnTimelineGrid.value?.revealLocatedTimelineTarget?.(locator);
  }
}

const cnDefaultTimelineHits = computed(() =>
  cnCompactWorkbench.value && !cnActiveEditOverlay.value
    ? projectCnDefaultTimelineHits({
        report: cnSettledDisplayReport.value,
        actors: cnPlanningActors.value,
        actions: cnPlanningActions.value,
        pets: cnPlanningPets.value,
        reportRevision: cnSettledDisplayReportRevision.value,
      })
    : [],
);
const cnDirectLoadoutModal = ref({
  open: false,
  mode: 'equipment',
  initialEquipSlotId: 1,
  characterId: null,
});
const cnDirectLoadoutModalCharacterId = computed(() => {
  const id = Number(cnDirectLoadoutModal.value.characterId ?? cnPlanningActiveHero.value?.characterId ?? 101010);
  return Number.isSafeInteger(id) && id > 0 ? id : 101010;
});
const cnDirectLoadoutModalHero = computed(() => {
  const targetId = cnDirectLoadoutModalCharacterId.value;
  return cnPlanningSource.value.heroes?.find(h => Number(h.characterId) === targetId) ?? cnPlanningActiveHero.value ?? null;
});
const cnDirectLoadoutModalCharacterName = computed(() => cnDirectLoadoutModalHero.value?.name ?? '');
const cnDirectLoadoutHeroElement = computed(() => {
  const hero = cnDirectLoadoutModalHero.value;
  if (!hero) return '';
  return [hero.elementId, hero.subElementId]
    .map(Number)
    .filter(id => Number.isInteger(id) && id > 0)
    .map(String)
    .join('/');
});
const cnDirectLoadoutPetSelection = computed(
  () => cnPlanningPetByCharacter.value[cnDirectLoadoutModalCharacterId.value] ?? null
);
const cnDirectLoadoutActivePet = computed(() => {
  const petId = cnDirectLoadoutPetSelection.value?.petId;
  return petId != null ? cnPlanningPets.value.find(pet => Number(pet.id) === Number(petId)) ?? null : null;
});
const cnDirectLoadoutModalBaseline = computed(() => {
  const targetId = cnDirectLoadoutModalCharacterId.value;
  return (
    cnPlanningBaselinesByCharacter.value[targetId] ??
    cnPlanningReferenceBaseline.value ??
    CN_PLANNING_REFERENCE_BASELINE
  );
});
const cnDirectLoadoutModalSupport = computed(() => {
  const support = cnPlanningCalculationSupport.value;
  const targetId = cnDirectLoadoutModalCharacterId.value;
  if (!support) return {};
  if (Number(support.characterId) === targetId && support.cultivation) return support;
  const member = support.members?.find(row => Number(row.characterId) === targetId);
  if (member) {
    return {
      ...support,
      characterId: targetId,
      cultivation: member.cultivation ?? support.cultivation,
      skillPlan: member.skillPlan ?? member.cultivation?.skillPlan ?? support.skillPlan,
      talentRanks: member.talentRanks ?? member.cultivation?.talentRanks ?? support.talentRanks,
      skillLevels: member.skillLevels ?? support.skillLevels,
    };
  }
  if (!cnDirectLoadoutModal.value.open) return support;
  return inspectCnWorkbenchPlanning({
    ...cnPlanningInspectionOptions.value,
    activeCharacterId: targetId,
  });
});
const cnDirectLoadoutModalResolvedEffects = computed(() => {
  const support = cnDirectLoadoutModalSupport.value;
  return support?.cultivation?.panel?.loadout?.resolvedEffects ?? [];
});
function openCnKiboDirectModal(characterId) {
  const resolvedCharId =
    characterId != null ? Number(characterId) : (cnPlanningActiveHero.value?.characterId ?? null);
  if (!resolvedCharId) return;
  selectCnPlanningActor(resolvedCharId);
  if (['build', 'pet'].includes(cnInspectorMode.value)) {
    closeCnInspector({ restoreFocus: false });
  }
  void loadCnPlanningLoadoutCatalog();
  cnDirectLoadoutModal.value = {
    open: true,
    mode: 'pet',
    initialEquipSlotId: 1,
    characterId: resolvedCharId,
  };
}
function handleCnDirectLoadoutSelectActor(characterId) {
  const resolved = Number(characterId);
  if (!Number.isSafeInteger(resolved) || resolved <= 0) return;
  selectCnPlanningActor(resolved);
  cnDirectLoadoutModal.value = {
    ...cnDirectLoadoutModal.value,
    characterId: resolved,
  };
}
function closeCnDirectLoadoutModal() {
  cnDirectLoadoutModal.value = {
    ...cnDirectLoadoutModal.value,
    open: false,
  };
}
function handleCnDirectLoadoutUpdateBaseline(payload) {
  if (!payload || typeof payload !== 'object') return;
  const targetId = cnDirectLoadoutModal.value.characterId ?? cnPlanningActiveHero.value?.characterId;
  if (targetId != null) {
    updateCnPlanningCharacterBaseline(targetId, payload);
  } else {
    updateCnPlanningReferenceBaseline(payload);
  }
}
function handleCnDirectLoadoutUpdatePet(payload) {
  if (!payload || typeof payload !== 'object') return;
  const targetId = cnDirectLoadoutModal.value.characterId ?? cnPlanningActiveHero.value?.characterId;
  if (targetId == null) return;
  updateCnPlanningCharacterPet(targetId, payload.key, payload.value);
}
const cnCombatReportSyncState = computed(() =>
  resolveCnCombatReportSyncState({
    openReport: cnCombatReport.value,
    reportRecomputed: cnReportRecomputed.value,
    openReportKey: cnCombatReportKey.value,
    inputKey: cnTimelineInputKey.value,
    supportSupported: cnPlanningCalculationSupport.value.supported,
    timelineStatus: cnTimelineStatus.value,
    calculationRunning: cnCalculationRunning.value,
    fullReportRefreshing: cnFullReportRefreshing.value,
    fullReportError: cnFullReportError.value,
    partialOverlay: cnActiveEditOverlay.value,
    partialDiagnosticCount: cnFullReportViewState.value.diagnostics?.length ?? 0,
    supportIssues: cnPlanningCalculationSupport.value.issues ?? [],
  })
);
const cnCombatReportDialogCrit = computed(() =>
  resolveCnCombatReportDialogCritProps({
    report: cnCombatReport.value,
    reportRecomputed: cnReportRecomputed.value,
    openReportKey: cnCombatReportKey.value,
    recoveredReplay: cnRecoveredReplay.value,
    workbenchCritMode: cnCritMode.value,
    workbenchCritSeed: cnCritSeed.value,
  })
);
const cnActionCountSummary = computed(() =>
  summarizeCnActionCounts({
    actionDrafts: actionDrafts.value,
    projectedActions: cnPlanningActions.value,
    recoveredReplay: cnRecoveredReplay.value,
  })
);
const cnPlayheadMs = computed(() => frameToMs(timelineCursorFrameIndex.value));
const importedAnalysisReportValidation = ref(null);
const analysisReportReproducibilityAudit = ref(null);
const analysisReportDialog = ref(null);
const analysisReportPngExporting = ref(false);
const undoHistoryStack = ref([]);
const redoHistoryStack = ref([]);
const workbenchRoot = ref(null);
const workbenchGrid = ref(null);
const workbenchLayout = ref(createInitialWorkbenchLayoutState());
const activeWorkbenchLayoutResize = ref('');
const actionLibraryTimelineEntryDrag = ref(null);
const lastActionPlacementProposal = ref(null);
const actionPlacementPreview = ref(null);
const actionPlacementMode = ref(WORKBENCH_ACTION_PLACEMENT_MODES.FREE);
const projectImportInput = ref(null);
const pngExportSurface = ref(null);
const pngExporting = ref(false);
const pngExportedAt = ref('');
const actionEditSource = ref(createEmptyWorkbenchActionEditSource());
const actionEditFocus = ref(createEmptyWorkbenchActionEditFocus());
const workbenchFlowDispatchState = ref(createEmptyWorkbenchFlowDispatchState());
const runtimeDiagnosticsStatus = ref('idle');
const runtimeDiagnosticsRevision = ref(0);
let runtimeDiagnosticsLoadPromise = null;
let workbenchLayoutResizeState = null;
let actionLibraryEntryPointerState = null;
let consumedLibraryPointerId = null;
let actionLibraryPreviewAnimationFrameId = null;
let actionLibraryPreviewAnimationFrameUsesTimeout = false;
let actionLibraryPreviewRequestSequence = 0;
let nextWorkbenchProjectIdentity = 1;
const workbenchProjectIdentityByProject = new WeakMap();
const timelineEntryPlacementPreviewCache = new WeakMap();
let workbenchLayoutApi = null;
let workbenchLayoutApiPromise = null;
const workbenchFlowPlanController = createWorkbenchFlowPlanController({
  getRuntimeProjection: () =>
    simulationResult.value.threeValueRuntimeProjection,
  getSelectedActionId: () => selectedActionId.value,
  getActionEditFocusSequence: () => actionEditFocus.value.sequence,
});
const workbenchFlowRuntime = createWorkbenchFlowRuntime({
  actionExists: actionId => Boolean(findActionDraftById(actionId)),
  applyActionSelectionState: selectionState =>
    applyActionSelectionState(selectionState),
  applyActionEditState: editState => applyActionEditState(editState),
  applyActionMutationRuntimeSyncState: syncState =>
    applyActionMutationRuntimeSyncState(syncState),
  setCalculatorScope: scope => {
    calculatorDiagnosticScope.value = scope;
  },
  getFirstRuntimeStatePointId: () =>
    getFirstRuntimeStatePointId(runtimeOutputs.value),
  isRuntimeOverviewActive: () => runtimeOverviewActive.value,
  isRuntimeStatePointSelected: () =>
    Boolean(
      findRuntimeStatePointContextById(
        runtimeOutputs.value,
        selectedStateCurvePointId.value
      )
    ),
  getCurrentRuntimeLogFocus: () => runtimeLogFocus.value,
  applyRuntimeViewPatch: patch => applyRuntimeViewPatch(patch),
});
const workbenchFlowController = createWorkbenchFlowController(
  createWorkbenchFlowPlanHandlers({
    flowPlanController: workbenchFlowPlanController,
    applyRuntimeFlowPlan: plan =>
      workbenchFlowRuntime.applyRuntimeFlowPlan(plan),
    applyActionEditFlowPlan: plan =>
      workbenchFlowRuntime.applyActionEditFlowPlan(plan),
  })
);

const mechanicsProfileCompatibilityInput = computed(() => ({
  mechanicsProfileSelection: mechanicsProfileSelection.value,
  scenarioWorkspace: scenarioWorkspace.value,
}));
const mechanicsProfileCompatibilityReport = computed(() =>
  createWorkbenchProfileCompatibilityReport(
    mechanicsProfileCompatibilityInput.value
  )
);
const gameDataCompatibilityInput = computed(() => ({
  gameDataBinding: gameDataBinding.value,
  configurationLibrary: configurationLibrary.value,
  scenarioWorkspace: scenarioWorkspace.value,
  selection: selection.value,
  teamSlots: teamSlots.value,
  actorConfigs: actorConfigs.value,
  actionDrafts: actionDrafts.value,
}));
const gameDataCompatibilityReport = computed(() =>
  createWorkbenchGameDataCompatibilityReport(gameDataCompatibilityInput.value)
);
const project = computed(() =>
  isCnPlanning.value
    ? {
        schemaVersion: 1,
        name: `${cnPlanningVersionLabel.value}来源规划（未计算）`,
        actions: cnPlanningActions.value,
        metadata: { timelineTopology: { summary: { energyCurveCount: 0 } } },
        time: { durationMs: timelineDurationMs.value },
      }
    : createCurrentWorkbenchProjectForActions(
        actionDrafts.value,
        actionRelations.value
      )
);
const canonicalCompilation = computed(() => {
  // A semantic planning axis is not an executable legacy project. Never enter
  // the second-test compiler, including reactive transitions while the view
  // switches branches or while an old watcher is still subscribed.
  if (isCnPlanning.value) {
    return {
      scenario: {
        actors: cnPlanningActors.value,
        actions: cnPlanningActions.value,
        enemy: { name: '未计算' },
        time: { durationMs: timelineDurationMs.value, fps: 60 },
      },
    };
  }
  void runtimeDiagnosticsRevision.value;
  const currentProject = project.value;
  if (machineAxisImportSession.value?.canonicalCompilation) {
    return machineAxisImportSession.value.canonicalCompilation;
  }
  recordWorkbenchPerformanceOperation('authoritativeCompile');
  const startedAt = readWorkbenchPerformanceClock();
  const result = WORKBENCH_HEADLESS_COMBAT_CORE.compile({
    schemaVersion: 1,
    project: currentProject,
  });
  recordWorkbenchPerformanceDuration(
    'authoritativeCompile',
    readWorkbenchPerformanceClock() - startedAt
  );
  return result;
});
const scenario = computed(() => canonicalCompilation.value.scenario);
const canonicalSimulation = computed(() => {
  if (isCnPlanning.value) {
    return {
      hashes: {},
      simulation: {
        summary: { formulaVersion: 'not-computed' },
        scenario: {
          actionCount: cnActionCountSummary.value.userActionCount,
          autoKiboProjectionCount: cnActionCountSummary.value.autoKiboProjectionCount,
          executedActionCount: null,
        },
        runtimeOutputs: {},
        verifiedActionVariantRuntime: null,
      },
    };
  }
  void runtimeDiagnosticsRevision.value;
  if (machineAxisImportSession.value?.canonicalRun) {
    return machineAxisImportSession.value.canonicalRun;
  }
  recordWorkbenchPerformanceOperation('authoritativeSimulation');
  const startedAt = readWorkbenchPerformanceClock();
  const result = WORKBENCH_HEADLESS_COMBAT_CORE.simulate(
    canonicalCompilation.value
  );
  recordWorkbenchPerformanceDuration(
    'authoritativeSimulation',
    readWorkbenchPerformanceClock() - startedAt
  );
  return result;
});
const canonicalTraceIndex = computed(() =>
  isCnPlanning.value
    ? { traceHash: '', summary: { actionCount: 0 }, actionViews: [], factsByIdentity: new Map() }
    : createCanonicalTraceViewIndex(canonicalSimulation.value, {
        actionResolutions: machineAxisImportSession.value?.actionResolutions ?? [],
        requestedActions: machineAxisImportSession.value?.contract?.actions ?? [],
      })
);
const simulationResult = computed(() => canonicalSimulation.value.simulation);
const machineAxisDialogSummary = computed(() => ({
  requestedActionCount:
    machineAxisImportSession.value?.contract?.actions?.length ??
    actionDrafts.value.length,
  executedActionCount: canonicalTraceIndex.value.actionViews.filter(
    action => action.execution?.execute !== false
  ).length,
  factCount: canonicalTraceIndex.value.factsByIdentity.size,
}));
const effectiveScenarioActions = computed(
  () =>
    simulationResult.value.effectiveActionTimeline?.scenario?.actions ??
    scenario.value.actions
);
const effectiveScenarioActionById = computed(
  () =>
    new Map(
      effectiveScenarioActions.value.map(action => [String(action.id), action])
    )
);
const currentWorkbenchPresetSummary = computed(() => ({
  actionCount: actionDrafts.value.length,
  actorNames: isCnPlanning.value ? cnPlanningActors.value.map(actor => actor.name) : scenario.value.actors.map(actor => actor.name),
  enemyName: isCnPlanning.value ? '未计算' : scenario.value.enemy.name,
}));
const activeWorkbenchScenario = computed(() =>
  getActiveWorkbenchScenario(scenarioWorkspace.value)
);
const runtimeOutputs = computed(() => simulationResult.value.runtimeOutputs);
const controlledActorCharacterId = computed(
  () =>
    initialRuntimeState.value?.controlledActor?.characterId ??
    teamSlots.value[0]?.characterId ??
    ''
);
const runtimeStatePointContexts = computed(() =>
  createRuntimeStatePointContexts(runtimeOutputs.value)
);
const effectIntervalProjection = computed(() =>
  projectEffectRuntimeIntervals({
    effectTimeline: runtimeOutputs.value.effectTimeline,
    durationMs: scenario.value.time.durationMs,
    frameRate: scenario.value.time.fps,
  })
);
const cycleSectionProjection = computed(() =>
  projectCycleSections({
    scenario: scenario.value,
    runtimeOutputs: runtimeOutputs.value,
    effectIntervals: effectIntervalProjection.value,
    statePointContexts: runtimeStatePointContexts.value,
  })
);
const selectedCycleSection = computed(
  () =>
    cycleSectionProjection.value.sections.find(
      section => section.sectionId === selectedCycleSectionId.value
    ) ??
    cycleSectionProjection.value.sections[0] ??
    null
);
const timelinePlaybackRange = computed(() => {
  const axisEndFrame = Math.max(0, msToFrame(scenario.value.time.durationMs));
  const section = selectedCycleSection.value;
  if (
    timelinePlaybackRangeMode.value === 'section' &&
    cycleBoundaries.value.length &&
    section
  ) {
    const startFrame = clampNumber(msToFrame(section.startMs), 0, axisEndFrame);
    const endFrame = clampNumber(
      msToFrame(section.endMs),
      startFrame + 1,
      Math.max(startFrame + 1, axisEndFrame)
    );
    return {
      mode: 'section',
      startFrame,
      endFrame,
      lastFrame: Math.max(startFrame, endFrame - 1),
      loop: true,
      sectionId: section.sectionId,
    };
  }
  return {
    mode: 'axis',
    startFrame: 0,
    endFrame: axisEndFrame,
    lastFrame: axisEndFrame,
    loop: false,
    sectionId: '',
  };
});
const selectedCycleInheritanceBoundary = computed(() =>
  cycleBoundaries.value.find(
    boundary => boundary.id === selectedCycleSection.value?.startBoundaryId
  )
);
const canCreateInheritedScenario = computed(() => {
  const boundary = selectedCycleInheritanceBoundary.value;
  return Boolean(
    boundary &&
    scenarioWorkspace.value.scenarios.length < MAX_WORKBENCH_SCENARIOS &&
    actionDrafts.value.some(
      action => Number(action.startMs) >= Number(boundary.timeMs)
    )
  );
});
const canAddCycleBoundaryAtContextTime = computed(() => {
  const timeMs = Number(actionContextMenu.value.targetStartMs);
  return (
    actionContextMenu.value.kind === 'actions' &&
    Number.isFinite(timeMs) &&
    timeMs > 0 &&
    timeMs < scenario.value.time.durationMs &&
    !cycleBoundaries.value.some(boundary => boundary.timeMs === timeMs)
  );
});
const comparisonBaselineProject = computed(() =>
  comparisonBaselineDraft.value
    ? createWorkbenchProjectFromDraft(comparisonBaselineDraft.value)
    : null
);
const comparisonBaselineCompilation = computed(() =>
  comparisonBaselineProject.value
    ? WORKBENCH_HEADLESS_COMBAT_CORE.compile({
        schemaVersion: 1,
        project: comparisonBaselineProject.value,
      })
    : null
);
const comparisonBaselineScenario = computed(
  () => comparisonBaselineCompilation.value?.scenario ?? null
);
const comparisonBaselineSimulationResult = computed(() => {
  void runtimeDiagnosticsRevision.value;
  return comparisonBaselineCompilation.value
    ? WORKBENCH_HEADLESS_COMBAT_CORE.simulate(
        comparisonBaselineCompilation.value
      ).simulation
    : null;
});
const comparisonBaselineEffectIntervals = computed(() => {
  if (!comparisonBaselineScenario.value) {
    return null;
  }
  return projectEffectRuntimeIntervals({
    effectTimeline:
      comparisonBaselineSimulationResult.value.runtimeOutputs.effectTimeline,
    durationMs: comparisonBaselineScenario.value.time.durationMs,
    frameRate: comparisonBaselineScenario.value.time.fps,
  });
});
const comparisonBaselineRuntimeStatePointContexts = computed(() =>
  comparisonBaselineSimulationResult.value
    ? createRuntimeStatePointContexts(
        comparisonBaselineSimulationResult.value.runtimeOutputs
      )
    : []
);
const comparisonBaselineContributionProjection = computed(() =>
  comparisonBaselineScenario.value
    ? projectCycleSections({
        scenario: comparisonBaselineScenario.value,
        runtimeOutputs: comparisonBaselineSimulationResult.value.runtimeOutputs,
        effectIntervals: comparisonBaselineEffectIntervals.value,
        statePointContexts: comparisonBaselineRuntimeStatePointContexts.value,
      })
    : null
);
const scenarioComparison = computed(() =>
  projectWorkbenchScenarioComparison({
    windowId: comparisonWindowId.value,
    current: {
      label: activeWorkbenchScenario.value?.name ?? '当前编辑',
      sourceKind: 'current-workbench-project',
      sourceId: scenarioWorkspace.value.activeScenarioId,
      scenario: scenario.value,
      runtimeOutputs: runtimeOutputs.value,
      effectIntervals: effectIntervalProjection.value,
      contributionProjection: cycleSectionProjection.value,
    },
    baseline: comparisonBaselineScenario.value
      ? {
          label: comparisonBaselineSource.value?.label ?? '基准方案',
          sourceKind:
            comparisonBaselineSource.value?.kind ?? 'comparison-baseline',
          sourceId: comparisonBaselineSource.value?.id ?? null,
          scenario: comparisonBaselineScenario.value,
          runtimeOutputs:
            comparisonBaselineSimulationResult.value.runtimeOutputs,
          effectIntervals: comparisonBaselineEffectIntervals.value,
          contributionProjection:
            comparisonBaselineContributionProjection.value,
        }
      : null,
  })
);
const selectedEffectInterval = computed(
  () =>
    effectIntervalProjection.value.intervals.find(
      interval => interval.intervalId === selectedEffectIntervalId.value
    ) ?? null
);
const selectedActionEffectRelation = computed(
  () =>
    runtimeOutputs.value.actionEffectRelationGraph.edges.find(
      edge => edge.edgeId === selectedActionEffectRelationId.value
    ) ?? null
);
const runtimeSelectedDetail = computed(() =>
  createRuntimeSelectedDetail({
    runtimeProjection: runtimeOutputs.value,
    selectedStateCurvePointId: selectedStateCurvePointId.value,
  })
);
const runtimeFocusSource = computed(() =>
  runtimeLogFocus.value.statePointId &&
  runtimeLogFocus.value.statePointId === selectedStateCurvePointId.value
    ? runtimeLogFocus.value.source
    : ''
);
const runtimeOverviewActive = computed(
  () =>
    calculatorDiagnosticScope.value === 'runtime' &&
    !selectedStateCurvePointId.value
);
const actionEditResultContext = computed(() =>
  createWorkbenchActionEditResultContext({
    source: actionEditSource.value,
    runtimeProjection: runtimeOutputs.value,
  })
);
const runtimeActionResults = computed(() =>
  createRuntimeActionResultMap(runtimeOutputs.value)
);
const runtimeSelectedActionReadiness = computed(() => {
  const actionId = runtimeSelectedDetail.value?.actionId;
  return (
    simulationResult.value.actionReadinessTimeline?.actions?.find(
      action => action.actionId === actionId
    ) ?? null
  );
});
const workbenchFlowModel = computed(() =>
  createWorkbenchFlowModel({
    selectedAction: selectedAction.value,
    generationBundle: simulationResult.value.threeValueGenerationBundle,
    runtimeProjection: simulationResult.value.threeValueRuntimeProjection,
    runtimeOutputs: runtimeOutputs.value,
    runtimeSelectedDetail: runtimeSelectedDetail.value,
    selectedStateCurvePointId: selectedStateCurvePointId.value,
    runtimeFocusSource: runtimeFocusSource.value,
    runtimeOverviewActive: runtimeOverviewActive.value,
    actionEditFocus: actionEditFocus.value,
    actionEditResultContext: actionEditResultContext.value,
    flowDispatchState: workbenchFlowDispatchState.value,
  })
);
const mainFlowWorkspaceView = computed(() =>
  createWorkbenchMainFlowWorkspaceView({
    flowModel: workbenchFlowModel.value,
  })
);
const sideInspectorPanelOrders = computed(() =>
  createSideInspectorPanelOrders(
    mainFlowWorkspaceView.value.inspector.mode,
    selectedTimelineIdentity.value?.kind
  )
);
const mainFlowCommandSurface = computed(() =>
  createWorkbenchMainFlowCommandSurface({
    flowModel: workbenchFlowModel.value,
    source: 'workbench-flow-panel',
    recoverySource: 'workbench-flow-recovery',
    runtimeReviewPrimarySource: 'runtime-review-primary',
  })
);
const mainFlowActionSurface = computed(() =>
  createWorkbenchMainFlowActionSurface({
    mainFlowCommandSurface: mainFlowCommandSurface.value,
  })
);
const runtimeReviewPrimaryOperationCommand = computed(
  () => mainFlowCommandSurface.value.runtimeReviewPrimary
);
const runtimeReviewPrimaryOperationView = computed(
  () => runtimeReviewPrimaryOperationCommand.value.view
);
const runtimeReviewLayoutMode = computed(() =>
  mainFlowWorkspaceView.value.reviewSelection.hasSelection ||
  mainFlowWorkspaceView.value.reviewSelection.hasPendingResult
    ? 'result-check'
    : 'overview'
);
const runtimeReviewResourceRole = computed(() =>
  runtimeReviewLayoutMode.value === 'result-check' ? 'primary' : 'overview'
);
const runtimeReviewEventRole = computed(() =>
  runtimeReviewLayoutMode.value === 'result-check' ? 'secondary' : 'overview'
);
const timelineDiagnostics = computed(() =>
  createTimelineDiagnostics({
    actors: scenario.value.actors,
    actions: effectiveScenarioActions.value,
    timelineTopology: project.value.metadata.timelineTopology,
  })
);
const insertionDiagnostics = computed(() =>
  createInsertionDiagnostics(scenario.value.actions)
);
const actionLibraryActor = computed(() => {
  return (
    scenario.value.actors.find(
      actor =>
        Number(actor.characterId) === Number(actionLibraryCharacterId.value)
    ) ?? scenario.value.actors[0]
  );
});
const actionLibrarySkills = computed(() =>
  getSkillsForCharacter(actionLibraryActor.value?.characterId)
);
const timelineEntryCatalog = computed(() => {
  void runtimeDiagnosticsRevision.value;
  const actorCharacterId = actionLibraryActor.value?.characterId;
  const skillEntries = getSkillActionCatalog(actionLibrarySkills.value, 1).map(
    entry => normalizeActionEntryInput(entry, actorCharacterId)
  );
  const defaultSkillEntry =
    skillEntries.find(
      entry => entry.kind !== 'normal-attack' && isActionEntrySchedulable(entry)
    ) ?? skillEntries.find(isActionEntrySchedulable);
  const kiboId = Number(actionLibraryActor.value?.loadout?.kiboId) || null;
  const defaultKiboEntry = (kiboActionsById.value.get(kiboId) ?? [])
    .map(entry =>
      normalizeKiboActionEntryInput(entry, kiboId, actorCharacterId)
    )
    .find(isActionEntrySchedulable);
  return [
    defaultSkillEntry
      ? createWorkbenchTimelineEntry({
          ...defaultSkillEntry,
          type: ACTION_TYPES.SKILL,
          label: defaultSkillEntry.label ?? '角色动作',
        })
      : null,
    createWorkbenchTimelineEntry({
      type: ACTION_TYPES.SWITCH,
      label: '切人',
    }),
    createWorkbenchTimelineEntry({
      type: ACTION_TYPES.RESOURCE,
      label: '资源',
    }),
    defaultKiboEntry
      ? createWorkbenchTimelineEntry({
          ...defaultKiboEntry,
          type: ACTION_TYPES.KIBO_EVENT,
        })
      : null,
    createWorkbenchTimelineEntry({
      type: ACTION_TYPES.ENEMY_EVENT,
      eventType: 'phase',
      label: '敌人事件',
    }),
  ].filter(Boolean);
});
const selectedAction = computed(() => {
  return (
    effectiveScenarioActions.value.find(
      action => action.id === selectedActionId.value
    ) ?? effectiveScenarioActions.value[0]
  );
});
const selectedDraft = computed(() => {
  return (
    actionDrafts.value.find(action => action.id === selectedActionId.value) ??
    actionDrafts.value[0] ?? {
      actorCharacterId: actionLibraryCharacterId.value,
      skillId: selection.value.skillId,
      level: 1,
    }
  );
});
const sideInspectorActionEditId = computed(() => {
  const actionId =
    actionEditFocus.value?.actionId ||
    actionEditResultContext.value?.actionId ||
    '';
  return actionId && actionId === selectedActionId.value ? actionId : '';
});
const sideInspectorSelectionKey = computed(() => {
  if (isCnPlanning.value) return selectedActionId.value ? `action:${selectedActionId.value}` : '';
  if (sideInspectorActionEditId.value) {
    return `action:${sideInspectorActionEditId.value}`;
  }
  if (selectedStateCurvePointId.value) {
    return `runtime:${selectedStateCurvePointId.value}`;
  }
  if (selectedActionId.value) return `action:${selectedActionId.value}`;
  return selectedTimelineIdentity.value?.key ?? '';
});
const sideInspectorTitle = computed(() => {
  if (sideInspectorActionEditId.value) {
    return selectedAction.value?.name ?? '动作详情';
  }
  if (selectedStateCurvePointId.value) return '运行结果';
  if (selectedActionId.value) {
    return selectedAction.value?.name ?? '动作详情';
  }
  return selectedTimelineIdentity.value?.label ?? '队伍配置';
});
const sideInspectorPanelOptions = computed(() => {
  if (sideInspectorActionEditId.value) {
    return [
      { key: 'properties', label: '动作' },
      { key: 'canonical-trace', label: '追踪' },
      { key: 'runtime-detail', label: '运行' },
      { key: 'action-rules', label: '规则' },
      { key: 'analysis', label: '分析' },
    ];
  }
  if (selectedStateCurvePointId.value) {
    return selectedActionId.value
      ? [
          { key: 'properties', label: '动作' },
          { key: 'canonical-trace', label: '追踪' },
          { key: 'runtime-detail', label: '运行' },
          { key: 'action-rules', label: '规则' },
          { key: 'analysis', label: '分析' },
        ]
      : [
          { key: 'runtime-detail', label: '运行' },
          { key: 'analysis', label: '分析' },
        ];
  }
  if (selectedActionId.value) {
    return [
      { key: 'properties', label: '动作' },
      { key: 'canonical-trace', label: '追踪' },
      { key: 'runtime-detail', label: '运行' },
      { key: 'action-rules', label: '规则' },
      { key: 'analysis', label: '分析' },
    ];
  }
  if (selectedTimelineIdentity.value?.kind === 'enemy') {
    return [
      { key: 'enemy', label: '敌人' },
      { key: 'configuration', label: '方案' },
      { key: 'analysis', label: '分析' },
    ];
  }
  return [
    { key: 'team-loadout', label: '队伍' },
    { key: 'configuration', label: '方案' },
    { key: 'analysis', label: '分析' },
  ];
});
const effectiveSideInspectorPanel = computed(() => {
  const available = sideInspectorPanelOptions.value;
  return available.some(panel => panel.key === sideInspectorActivePanel.value)
    ? sideInspectorActivePanel.value
    : (available[0]?.key ?? '');
});
const sideInspectorVisible = computed(
  () =>
    Boolean(sideInspectorSelectionKey.value) &&
    dismissedSideInspectorKey.value !== sideInspectorSelectionKey.value
);

watch(sideInspectorSelectionKey, (nextKey, previousKey) => {
  if (
    nextKey &&
    nextKey !== previousKey &&
    !sideInspectorPanelOptions.value.some(
      panel => panel.key === sideInspectorActivePanel.value
    )
  ) {
    sideInspectorActivePanel.value = resolveDefaultSideInspectorPanel();
  }
});
const workbenchHistoryView = computed(() => ({
  canUndo: undoHistoryStack.value.length > 0,
  canRedo: redoHistoryStack.value.length > 0,
  undoCount: undoHistoryStack.value.length,
  redoCount: redoHistoryStack.value.length,
}));
const workbenchLayoutClasses = computed(() => ({
  'layout-left-collapsed': workbenchLayout.value.leftPanelCollapsed,
  'layout-right-collapsed': workbenchLayout.value.rightPanelCollapsed,
}));
const workbenchLayoutStyle = computed(() => ({
  '--workbench-left-panel-width': `${workbenchLayout.value.leftPanelWidth}px`,
  '--workbench-right-panel-width': `${workbenchLayout.value.rightPanelWidth}px`,
}));

watch(
  selectedActionId,
  actionId => {
    if (actionId) selectedTimelineIdentity.value = null;
    if (actionId && !selectedActionIds.value.includes(actionId)) {
      selectedActionIds.value = [actionId];
      actionSelectionAnchorId.value = actionId;
    }
  },
  { flush: 'sync' }
);

watch(sideInspectorSelectionKey, (nextKey, previousKey) => {
  if (nextKey !== previousKey) dismissedSideInspectorKey.value = '';
});

watch(
  () => scenarioWorkspace.value.activeScenarioId,
  () => closeLoadoutPicker()
);

watch(
  () => isCnPlanning.value ? [] : effectIntervalProjection.value.intervals,
  intervals => {
    if (!selectedEffectIntervalId.value) {
      if (
        selectedEffectEventId.value &&
        !intervals.some(interval =>
          interval.lifecycleEventIds.includes(selectedEffectEventId.value)
        )
      ) {
        selectedEffectEventId.value = '';
      }
      return;
    }
    const interval = intervals.find(
      item => item.intervalId === selectedEffectIntervalId.value
    );
    if (!interval) {
      selectedEffectIntervalId.value = '';
      selectedEffectEventId.value = '';
      return;
    }
    if (!interval.lifecycleEventIds.includes(selectedEffectEventId.value)) {
      selectedEffectEventId.value = interval.selectionEventId;
    }
  }
);

watch(
  () => isCnPlanning.value ? [] : runtimeOutputs.value.actionEffectRelationGraph.edges,
  edges => {
    if (!selectedActionEffectRelationId.value) {
      return;
    }
    const relation = edges.find(
      edge => edge.edgeId === selectedActionEffectRelationId.value
    );
    if (!relation) {
      selectedActionEffectRelationId.value = '';
      return;
    }
    const interval = effectIntervalProjection.value.intervals.find(item =>
      item.lifecycleEventIds.includes(relation.runtimeEventId)
    );
    selectedEffectIntervalId.value = interval?.intervalId ?? '';
    selectedEffectEventId.value = relation.runtimeEventId ?? '';
    selectTimelineFrame({
      timeMs: relation.targetTimeMs,
      source: 'action-effect-relation-refresh',
    });
  }
);

watch(
  () => isCnPlanning.value ? '' : (runtimeSelectedDetail.value?.statePointId ?? ''),
  (statePointId, previousStatePointId) => {
    if (statePointId !== previousStatePointId) {
      selectedEffectIntervalId.value = '';
      selectedEffectEventId.value = '';
      selectedActionEffectRelationId.value = '';
    }
  }
);

watch(
  [selectedStateCurvePointId, computed(() => isCnPlanning.value ? [] : runtimeStatePointContexts.value)],
  ([statePointId, contexts]) => {
    if (!statePointId) {
      return;
    }
    pauseTimelinePlayback();
    const context = contexts.find(item => item.statePointId === statePointId);
    const frameIndex = Number(
      context?.row?.frameIndex ??
        context?.point?.frameIndex ??
        msToFrame(context?.row?.timeMs ?? context?.point?.timeMs)
    );
    if (Number.isFinite(frameIndex)) {
      timelineCursorFrameIndex.value = clampNumber(
        Math.round(frameIndex),
        0,
        msToFrame(scenario.value.time.durationMs)
      );
    }
  }
);

watch(
  actionDrafts,
  actions => {
    const normalized = normalizeWorkbenchActionSelection(
      actions,
      selectedActionIds.value,
      selectedActionId.value
    );
    selectedActionIds.value = normalized.selectedActionIds;
    selectedActionId.value = normalized.primaryActionId;
    if (!normalized.selectedActionIds.includes(actionSelectionAnchorId.value)) {
      actionSelectionAnchorId.value = normalized.primaryActionId;
    }
    const synchronizedRelations = synchronizeWorkbenchActionRelationGaps(
      actionRelations.value,
      actions
    );
    if (
      JSON.stringify(synchronizedRelations) !==
      JSON.stringify(actionRelations.value)
    ) {
      actionRelations.value = synchronizedRelations;
    }
    if (
      selectedActionRelationId.value &&
      !synchronizedRelations.some(
        relation => relation.id === selectedActionRelationId.value
      )
    ) {
      selectedActionRelationId.value = '';
    }
  },
  { flush: 'sync' }
);

watch(
  () => isCnPlanning.value ? null : simulationResult.value.verifiedActionVariantRuntime,
  variantRuntime => {
    if (reconcilingAttackInputIntentGroups || !variantRuntime?.ready) return;
    const actorIdByActionId = new Map(
      scenario.value.actions.map(action => [String(action.id), action.actorId])
    );
    const reconciled = reconcileWorkbenchAttackInputIntentGroups({
      actions: actionDrafts.value,
      graph: getVerifiedActionVariantGraph(),
      variantRuntime,
      effectIntervals: effectIntervalProjection.value.intervals,
      resolveMapping: action =>
        getVerifiedCombatActionMapping({
          type: ACTION_TYPES.SKILL,
          skillId: action.attackInputIntent?.sourceSkillId ?? action.skillId,
          actionVariantIndex:
            action.attackInputIntent?.actionVariantIndex ??
            action.actionVariantIndex ??
            0,
          actor: { characterId: action.actorCharacterId },
        }),
      resolveActorId: action =>
        actorIdByActionId.get(String(action.id)) ??
        resolveScenarioActorId(action.actorCharacterId),
    });
    if (!reconciled.changed) return;
    reconcilingAttackInputIntentGroups = true;
    actionDrafts.value = normalizeWorkbenchActionDrafts(
      reconciled.actions,
      selection.value,
      teamSlots.value
    );
    void nextTick().then(() => {
      reconcilingAttackInputIntentGroups = false;
    });
  },
  { flush: 'post', immediate: true }
);

function createInitialWorkbenchLayoutState() {
  return {
    mode: 'balanced',
    leftPanelWidth: DEFAULT_WORKBENCH_LEFT_PANEL_WIDTH,
    rightPanelWidth: DEFAULT_WORKBENCH_RIGHT_PANEL_WIDTH,
    leftPanelCollapsed: false,
    rightPanelCollapsed: false,
  };
}

function getWorkbenchLayoutApi() {
  if (!workbenchLayoutApiPromise) {
    workbenchLayoutApiPromise = import('../domain/workbenchLayout').then(
      api => {
        workbenchLayoutApi = api;
        return api;
      }
    );
  }
  return workbenchLayoutApiPromise;
}

async function persistWorkbenchLayout() {
  const api = await getWorkbenchLayoutApi();
  api.saveWorkbenchLayoutState(getLocalStorage(), workbenchLayout.value);
}

async function setWorkbenchLayoutMode(mode) {
  const api = await getWorkbenchLayoutApi();
  endWorkbenchLayoutResize();
  workbenchLayout.value = api.applyWorkbenchLayoutMode(
    workbenchLayout.value,
    mode
  );
  if (mode === 'review') dismissedSideInspectorKey.value = '';
  await persistWorkbenchLayout();
}

async function toggleWorkbenchLayoutSide(panel) {
  const api = await getWorkbenchLayoutApi();
  endWorkbenchLayoutResize();
  workbenchLayout.value = api.toggleWorkbenchLayoutPanel(
    workbenchLayout.value,
    panel
  );
  await persistWorkbenchLayout();
}

async function resetWorkbenchLayout() {
  const api = await getWorkbenchLayoutApi();
  endWorkbenchLayoutResize();
  workbenchLayout.value = api.createDefaultWorkbenchLayoutState();
  await persistWorkbenchLayout();
}

async function resetWorkbenchLayoutPanel(panel) {
  const api = await getWorkbenchLayoutApi();
  const width =
    panel === 'left'
      ? DEFAULT_WORKBENCH_LEFT_PANEL_WIDTH
      : DEFAULT_WORKBENCH_RIGHT_PANEL_WIDTH;
  workbenchLayout.value = api.resizeWorkbenchLayoutPanel(
    workbenchLayout.value,
    panel,
    width
  );
  await persistWorkbenchLayout();
}

function beginWorkbenchLayoutResize(panel, event) {
  if ((event?.button != null && event.button !== 0) || !workbenchLayoutApi) {
    return;
  }
  event?.preventDefault?.();
  activeWorkbenchLayoutResize.value = panel;
  workbenchLayoutResizeState = {
    panel,
    startX: Number(event?.clientX) || 0,
    startWidth:
      panel === 'left'
        ? workbenchLayout.value.leftPanelWidth
        : workbenchLayout.value.rightPanelWidth,
  };
  if (typeof document !== 'undefined') {
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';
  }
  window?.addEventListener?.('pointermove', applyWorkbenchLayoutResize);
  window?.addEventListener?.('pointerup', endWorkbenchLayoutResize);
}

function applyWorkbenchLayoutResize(event) {
  if (!workbenchLayoutResizeState) {
    return;
  }
  const { panel, startX, startWidth } = workbenchLayoutResizeState;
  const deltaX = (Number(event?.clientX) || 0) - startX;
  workbenchLayout.value =
    workbenchLayoutApi.resizeWorkbenchLayoutPanelFromPointer(
      workbenchLayout.value,
      {
        panel,
        startWidth,
        deltaX,
        containerWidth: workbenchGrid.value?.getBoundingClientRect?.().width,
      }
    );
}

function endWorkbenchLayoutResize() {
  if (!workbenchLayoutResizeState && !activeWorkbenchLayoutResize.value) {
    return;
  }
  workbenchLayoutResizeState = null;
  activeWorkbenchLayoutResize.value = '';
  if (typeof document !== 'undefined') {
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }
  window?.removeEventListener?.('pointermove', applyWorkbenchLayoutResize);
  window?.removeEventListener?.('pointerup', endWorkbenchLayoutResize);
  void persistWorkbenchLayout();
}

async function handleWorkbenchLayoutResizeKey(panel, event) {
  if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event?.key)) {
    return;
  }
  event.preventDefault();
  if (event.key === 'Home') {
    await resetWorkbenchLayoutPanel(panel);
    return;
  }
  const api = await getWorkbenchLayoutApi();
  const direction = event.key === 'ArrowRight' ? 1 : -1;
  workbenchLayout.value = api.nudgeWorkbenchLayoutPanel(workbenchLayout.value, {
    panel,
    direction,
    containerWidth: workbenchGrid.value?.getBoundingClientRect?.().width,
  });
  await persistWorkbenchLayout();
}

function estimateCnLibraryEntryDurationMs(entry, characterId) {
  if (!entry) return 1200;
  if (entry.type === 'switch') return 600;
  const charId = Number(characterId);
  const skillId = Number(entry.skillId);
  if (isPublicCnPlanning.value && entry.type === 'skill' && entry.normalAttackMode !== 'chain') {
    const staticEntry = lookupCnStaticHandoffEntry({
      sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
      characterId: charId,
      skillId,
      formIndex: 0,
      actionKind: entry.normalAttackMode === 'single' ? 'normal-attack' : undefined,
    });
    if (staticEntry?.actionKind === 'dodge') {
      const dodgeNominalMs = staticEntry.transitions?.dodge?.status === 'verified' &&
        Number.isFinite(staticEntry.transitions.dodge.safeDeltaMs) && staticEntry.transitions.dodge.safeDeltaMs > 0
        ? staticEntry.transitions.dodge.safeDeltaMs
        : staticEntry.naturalStopDeltaMs;
      if (Number.isFinite(dodgeNominalMs) && dodgeNominalMs > 0) {
        return dodgeNominalMs;
      }
    }
    const cutoff = lookupCnStaticActionBestCutoffMs({
      sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
      characterId: charId,
      skillId,
      formIndex: 0,
      actionKind: entry.normalAttackMode === 'single' ? 'normal-attack' : undefined,
    });
    if (Number.isFinite(cutoff?.bestCutoffDeltaMs) && cutoff.bestCutoffDeltaMs > 0) {
      return cutoff.bestCutoffDeltaMs;
    }
    if (Number.isFinite(cutoff?.naturalStopDeltaMs) && cutoff.naturalStopDeltaMs > 0) {
      return cutoff.naturalStopDeltaMs;
    }
  }
  if (entry.normalAttackMode === 'single') return 600;
  const catalogAction = cnPlanningActionCatalog.value?.actions?.find(
    action => Number(action.skillId) === skillId
  );
  if (Number.isFinite(Number(catalogAction?.estimatedDurationMs)) && Number(catalogAction.estimatedDurationMs) > 0) {
    return Number(catalogAction.estimatedDurationMs);
  }
  const observed = (cnPlanningActions.value ?? []).find(
    action =>
      (Number(action.actorCharacterId) === charId || action.actorId === `actor-${charId}`) &&
      Number(action.skillId) === skillId &&
      Number.isFinite(Number(action.displayDurationMs ?? action.durationMs)) &&
      Number(action.displayDurationMs ?? action.durationMs) > 0
  );
  if (observed && entry.normalAttackMode !== 'chain') {
    return Number(observed.displayDurationMs ?? observed.durationMs);
  }
  const frames = Number(catalogAction?.planningDurationFrames);
  if (Number.isFinite(frames) && frames > 30) {
    return Math.round((frames / 60) * 1000);
  }
  return entry.normalAttackMode === 'chain' ? 2400 : 1200;
}

function resolveCnEntrySlotMeta(entry, sourceActorId) {
  const heroSlots = ['--slot-a', '--slot-b', '--slot-c'];
  const kiboSlots = ['--kibo-1', '--kibo-2', '--kibo-3'];
  const actorIndex = Math.max(0, cnPlanningActors.value.findIndex(actor => actor.id === sourceActorId));
  const actor = cnPlanningActors.value[actorIndex] ?? cnPlanningActors.value[0] ?? null;
  if (entry?.type === 'switch') {
    return { ownerName: '切人', slotColorVar: '--warn' };
  }
  if (entry?.type === 'kiboEvent') {
    const petId = actor ? cnPlanningPetByCharacter.value[actor.characterId]?.petId : null;
    const petName = petId ? cnPlanningPets.value.find(pet => Number(pet.id) === Number(petId))?.name : '';
    return { ownerName: petName || '奇波', slotColorVar: kiboSlots[actorIndex % kiboSlots.length] };
  }
  return { ownerName: actor?.name ?? '', slotColorVar: heroSlots[actorIndex % heroSlots.length] };
}

const cnDraggingLibraryEntryKey = computed(() => {
  const drag = actionLibraryTimelineEntryDrag.value;
  if (!drag?.active || !drag.entry) return '';
  if (drag.entry.type === 'switch') return 'switch';
  if (drag.entry.type === 'kiboEvent') return `kibo:${drag.entry.skillId ?? ''}`;
  const mode = drag.entry.normalAttackMode === 'single' ? 'single' : 'default';
  return `skill:${drag.entry.skillId ?? ''}:${mode}`;
});

const cnLibraryDragGhost = computed(() => {
  const drag = actionLibraryTimelineEntryDrag.value;
  if (!drag?.active || !drag.entry) {
    return { active: false };
  }
  const targetRow = drag.targetLaneId
    ? workbenchRoot.value?.querySelector?.(`[data-testid="workbench-timeline-lane-label"][data-lane-id="${drag.targetLaneId}"]`)
    : null;
  const targetActor = cnPlanningActors.value.find(actor => actor.id === drag.targetLaneId);
  const baseLaneLabel =
    drag.targetLaneLabel ||
    targetActor?.name ||
    (drag.entry.type === 'kiboEvent' ? drag.ownerName : '') ||
    targetRow?.querySelector?.('strong')?.textContent?.trim() ||
    '';
  const handoffStateInfo = classifyCnHandoffState(drag.handoffGuide ?? null, drag.handoffSnap ?? null);
  const snapBadge = handoffStateInfo.badgeText
    || (drag.altKey && (drag.handoffGuide || drag.handoffExtraPoints?.length) ? 'Alt 已解除磁吸' : '');
  const targetLaneLabel = [baseLaneLabel, snapBadge].filter(Boolean).join(' · ');
  let ghostClientY = Number(drag.clientY) || 0;
  if (drag.targetLaneId) {
    const laneRowEl = workbenchRoot.value?.querySelector?.(`[data-testid="workbench-timeline-row"][data-lane-id="${drag.targetLaneId}"]`);
    const rowTop = laneRowEl?.getBoundingClientRect?.()?.top;
    if (Number.isFinite(rowTop) && rowTop > 0) {
      // CnLibraryDragGhost offsets top by clientY - 24; keep top >= rowTop + 36 so it never covers Row 0/1 handoff tags.
      ghostClientY = Math.max(ghostClientY, rowTop + 60);
    }
  }
  const derivedDisplay = drag.display ?? null;
  return {
    active: true,
    clientX: Number(drag.clientX) || 0,
    clientY: ghostClientY,
    label: drag.label || drag.entry.label || '',
    formBadge: derivedDisplay?.badge || '',
    formBadgeTone: derivedDisplay?.variantKey === 'special-heavy' ? 'outlined' : 'solid',
    handoffState: handoffStateInfo.state || '',
    ownerName: drag.ownerName || '',
    estimatedDurationMs: Number(drag.estimatedDurationMs) || 1200,
    slotColorVar: drag.slotColorVar || '--slot-a',
    inTimeline: Boolean(drag.targetLaneId),
    startMs: Number(drag.startMs) || 0,
    targetLaneLabel,
    isSwitch: drag.entry.type === 'switch',
  };
});

function beginActionLibraryEntryPointerDrag(payload = {}) {
  const entry = createWorkbenchTimelineEntry(payload.entry);
  if (!entry) {
    return;
  }
  cancelActionLibraryEntryPointerDrag();
  const sourceActorId = isCnPlanning.value ? cnPlanningLibraryActorId.value : null;
  const { ownerName, slotColorVar } = isCnPlanning.value
    ? resolveCnEntrySlotMeta(entry, sourceActorId)
    : { ownerName: '', slotColorVar: '--slot-a' };
  const estimatedDurationMs = isCnPlanning.value
    ? estimateCnLibraryEntryDurationMs(entry, cnPlanningActiveHero.value?.characterId)
    : 0;
  actionLibraryEntryPointerState = {
    kind: 'entry',
    entry,
    sourceActorId,
    ownerName,
    slotColorVar,
    estimatedDurationMs,
    pointerId: Number(payload.pointerId),
    startX: Number(payload.clientX) || 0,
    startY: Number(payload.clientY) || 0,
    active: false,
    targetLaneId: '',
    previewKey: '',
  };
  actionLibraryTimelineEntryDrag.value = {
    entry,
    label: entry.label ?? '',
    ownerName,
    slotColorVar,
    estimatedDurationMs,
    active: false,
    targetLaneId: '',
  };
  window?.addEventListener?.(
    'pointermove',
    handleActionLibraryEntryPointerMove,
    { passive: false }
  );
  window?.addEventListener?.(
    'pointerup',
    completeActionLibraryEntryPointerDrag
  );
  window?.addEventListener?.(
    'pointercancel',
    cancelActionLibraryEntryPointerDrag
  );
  window?.addEventListener?.('keydown', handleActionLibraryDragModifierKey);
  window?.addEventListener?.('keyup', handleActionLibraryDragModifierKey);
  window?.addEventListener?.('blur', handleActionLibraryDragWindowBlur);
}

function beginTimelineFragmentPointerDrag(payload = {}) {
  const fragment = workbenchTimelineFragments.value.find(
    item => item.id === payload.fragmentId
  );
  const compatibility = evaluateWorkbenchTimelineFragmentCompatibility(
    fragment,
    {
      teamSlots: teamSlots.value,
      actorConfigs: actorConfigs.value,
      kiboActionsById: kiboActionCatalogLoaded.value
        ? kiboActionsById.value
        : null,
    }
  );
  if (!fragment || compatibility.status !== 'valid') {
    draftStatus.value =
      compatibility.issues[0]?.message ?? '片段身份或来源不兼容';
    return;
  }
  cancelActionLibraryEntryPointerDrag();
  actionLibraryEntryPointerState = {
    kind: 'fragment',
    fragment,
    pointerId: Number(payload.pointerId),
    startX: Number(payload.clientX) || 0,
    startY: Number(payload.clientY) || 0,
    active: false,
    targetLaneId: '',
    previewKey: '',
  };
  actionLibraryTimelineEntryDrag.value = {
    fragmentId: fragment.id,
    label: fragment.name,
    active: false,
    targetLaneId: '',
  };
  window?.addEventListener?.(
    'pointermove',
    handleActionLibraryEntryPointerMove,
    { passive: false }
  );
  window?.addEventListener?.(
    'pointerup',
    completeActionLibraryEntryPointerDrag
  );
  window?.addEventListener?.(
    'pointercancel',
    cancelActionLibraryEntryPointerDrag
  );
  window?.addEventListener?.('keydown', handleActionLibraryDragModifierKey);
  window?.addEventListener?.('keyup', handleActionLibraryDragModifierKey);
  window?.addEventListener?.('blur', handleActionLibraryDragWindowBlur);
}

function handleActionLibraryEntryPointerMove(event) {
  const state = actionLibraryEntryPointerState;
  if (!state || Number(event.pointerId) !== state.pointerId) {
    return;
  }
  if (!state.active) {
    const distance = Math.hypot(
      Number(event.clientX) - state.startX,
      Number(event.clientY) - state.startY
    );
    if (distance < 4) {
      return;
    }
    state.active = true;
    if (state.kind === 'entry') consumedLibraryPointerId = state.pointerId;
  }
  event.preventDefault();
  state.clientX = event.clientX;
  state.clientY = event.clientY;
  state.altKey = Boolean(event.altKey);
  updateActionLibraryDrop(state);
}

function handleActionLibraryDragModifierKey(event) {
  const state = actionLibraryEntryPointerState;
  if (!state?.active || event.key !== 'Alt') return;
  state.altKey = Boolean(event.altKey);
  updateActionLibraryDrop(state);
}

function handleActionLibraryDragWindowBlur() {
  if (!actionLibraryEntryPointerState) return;
  actionLibraryEntryPointerState.altKey = false;
  cancelActionLibraryEntryPointerDrag();
}

function refreshActionLibraryDrop() {
  if (actionLibraryEntryPointerState?.active) updateActionLibraryDrop(actionLibraryEntryPointerState);
}

function resolveCnTimelineCanvasRect() {
  const root = workbenchRoot.value;
  if (!root) return null;
  const viewport = root.querySelector('[data-testid="workbench-timeline-viewport"]');
  const scale = root.querySelector('.scale-viewport');
  const vpRect = viewport?.getBoundingClientRect?.();
  if (vpRect?.width > 0 && vpRect?.height > 0) {
    const scRect = scale?.getBoundingClientRect?.();
    const top = scRect?.height > 0 ? Math.min(scRect.top, vpRect.top) : vpRect.top;
    return { left: vpRect.left, right: vpRect.right, top, bottom: vpRect.bottom };
  }
  const rows = [...root.querySelectorAll('[data-testid="workbench-timeline-row"]')];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const row of rows) {
    const r = row.getBoundingClientRect?.();
    if (!r?.width || !r?.height) continue;
    left = Math.min(left, r.left);
    right = Math.max(right, r.right);
    top = Math.min(top, r.top);
    bottom = Math.max(bottom, r.bottom);
  }
  return Number.isFinite(left) ? { left, right, top, bottom } : null;
}

function resolveCnMagneticDropLaneId(state, hoveredLaneId, pointer = state) {
  const direct = resolveLibraryDropLaneId(state, hoveredLaneId);
  if (direct) return direct;
  if (!isCnPlanning.value || state.kind !== 'entry') return '';
  const canvas = resolveCnTimelineCanvasRect();
  const x = Number(pointer?.clientX);
  const y = Number(pointer?.clientY);
  if (!canvas || !Number.isFinite(x) || !Number.isFinite(y)) return '';
  if (x < canvas.left || x > canvas.right || y < canvas.top || y > canvas.bottom) return '';
  const root = workbenchRoot.value;
  if (!root) return '';
  const legalRows = [...root.querySelectorAll('[data-testid="workbench-timeline-row"]')].filter(row => {
    const id = row.dataset.laneId;
    return Boolean(id && resolveLibraryDropLaneId(state, id));
  });
  if (legalRows.length === 1) {
    return legalRows[0].dataset.laneId;
  }
  if (legalRows.length > 1) {
    let bestId = '';
    let bestDist = Infinity;
    for (const row of legalRows) {
      const r = row.getBoundingClientRect?.();
      if (!r?.height) continue;
      const dist = Math.abs(y - (r.top + r.height / 2));
      if (dist < bestDist) {
        bestDist = dist;
        bestId = row.dataset.laneId;
      }
    }
    return bestId;
  }
  return '';
}

function resolveCnLibraryEntryPresentationHint(entry, targetLaneId, startMs) {
  if (
    !isPublicCnPlanning.value ||
    cnRecoveredReplay.value ||
    !entry ||
    entry.type !== 'skill' ||
    entry.normalAttackMode === 'chain' ||
    !targetLaneId ||
    !Number.isFinite(Number(startMs))
  ) {
    return null;
  }
  const lane = resolveWorkbenchTimelineLaneTarget(targetLaneId);
  const characterId = Number(lane?.characterId);
  const hero = cnPlanningActiveHero.value;
  if (!Number.isSafeInteger(characterId) || Number(hero?.characterId) !== characterId) {
    return null;
  }
  const skillId = Number(entry.skillId);
  if (!Number.isSafeInteger(skillId)) return null;
  const heroAction = hero?.actions?.find(action => Number(action.skillId) === skillId);
  const effectiveReport = cnTimelineReport.value ?? null;
  return resolveCnNextPresentationHint({
    actions: actionDrafts.value,
    report: effectiveReport,
    current: cnTimelineReportKey.value === cnTimelineInputKey.value,
    reportContextKey: cnTimelineReportContextKey.value,
    contextKey: cnHandoffContextKey.value,
    stanceWindows: effectiveReport?.stanceWindows,
    targetStartMs: snapCnPlanningInputMs(startMs),
    actorId: `actor-${characterId}`,
    characterId,
    skillId,
    actionKind: heroAction?.actionKind,
    sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
    prefixKey: cnActiveHandoffPrefixKey.value || undefined,
    baseline: cnPlanningExecutionBaseline.value,
    baselinesByCharacter: cnPlanningBaselinesByCharacter.value,
  });
}

function cancelCnDragLiveFrameRaf() {
  if (cnDragLiveRafId === null) return;
  if (cnDragLiveRafUsesTimeout) {
    window?.clearTimeout?.(cnDragLiveRafId);
  } else {
    window?.cancelAnimationFrame?.(cnDragLiveRafId);
  }
  cnDragLiveRafId = null;
  cnDragLiveRafUsesTimeout = false;
}

function clearCnDragLiveBridge() {
  cnDragLiveBridgeFrame.value = null;
  cnDragLiveBridgeKey.value = '';
}

function clearCnDragLiveProjection({ keepBridge = false } = {}) {
  cancelCnDragLiveFrameRaf();
  cnDragLivePendingPayload = null;
  cnDragLiveFrame.value = null;
  cnDragLiveIndexCache = null;
  if (!keepBridge) {
    clearCnDragLiveBridge();
  }
}

function ensureCnDragLiveIndex() {
  // Strictly accept a baseReport only when it matches the current semantic input key.
  // Never mix a stale settled report (from an earlier inputKey/action snapshot) with
  // edited actionDrafts; downgrade cleanly to a cold-start index so untouched earlier
  // actions never inherit stale pre-edit CD/Buff bars marked as 'verified'.
  const currentReport =
    cnTimelineReportKey.value === cnTimelineInputKey.value
      ? cnDisplayFullReport.value
      : null;
  const currentOverlay =
    cnEditOverlayKey.value === cnTimelineInputKey.value
      ? cnActiveEditOverlay.value
      : null;
  const baseReport = currentReport ?? currentOverlay ?? null;
  const cacheKey = `${cnTimelineInputKey.value}|${currentReport ? cnSettledDisplayReportRevision.value : currentOverlay ? `ov:${currentOverlay.revision ?? ''}` : 'cold'}|${timelineDurationMs.value}`;
  if (cnDragLiveIndexCache && cnDragLiveIndexCache.key === cacheKey) {
    return cnDragLiveIndexCache.index;
  }
  const index = buildCnDragLiveIndex({
    baseReport,
    actions: actionDrafts.value,
    catalog: cnPlanningSource.value?.catalog ?? null,
    observationMs: timelineDurationMs.value,
    teamSlots: teamSlots.value,
    baselinesByCharacter: cnPlanningBaselinesByCharacter.value,
  });
  cnDragLiveIndexCache = { key: cacheKey, index };
  return index;
}

function scheduleCnDragLiveProjection(payload) {
  if (!cnCompactWorkbench.value || !isCnPlanning.value || cnRecoveredReplay.value) return;
  if (cnHitOriginGraphSession.value?.origin === 'panel') {
    cnHitOriginGraphSession.value = null;
  }
  cnDragLivePendingPayload = payload;
  if (cnDragLiveRafId !== null) return;
  const flush = () => {
    cnDragLiveRafId = null;
    cnDragLiveRafUsesTimeout = false;
    const next = cnDragLivePendingPayload;
    cnDragLivePendingPayload = null;
    if (!next) return;
    if (!cnCompactWorkbench.value || !isCnPlanning.value || cnRecoveredReplay.value) return;
    try {
      const index = ensureCnDragLiveIndex();
      const frame = projectCnDragLiveFrame(index, next);
      cnDragLiveFrame.value = frame ? markRaw(frame) : null;
    } catch {
      cnDragLiveFrame.value = null;
    }
  };
  if (typeof window?.requestAnimationFrame === 'function') {
    cnDragLiveRafId = window.requestAnimationFrame(flush);
    return;
  }
  cnDragLiveRafUsesTimeout = true;
  cnDragLiveRafId = window?.setTimeout?.(flush, 0) ?? null;
}

function resolveCnLibraryDragInsertedAction(entry, laneId, startMs, staticChainPlan = null) {
  const lane = resolveWorkbenchTimelineLaneTarget(laneId);
  if (!entry || !lane) return null;
  const snappedStartMs = snapCnPlanningInputMs(startMs);
  if (entry.type === 'switch') {
    if (cnPlanningActors.value.length < 2) return null;
    const inserted = createCnPlanningSwitchDraft({
      id: 'cn-drag-switch',
      catalog: cnPlanningSource.value.catalog,
      actorCharacterId: cnSwitchSourceAt(snappedStartMs),
      targetCharacterId: lane.characterId,
      startMs: snappedStartMs,
    });
    return {
      insertedAction: inserted,
      draftActions: [...actionDrafts.value, inserted],
    };
  }
  if (entry.normalAttackMode === 'chain') {
    if (staticChainPlan?.status === 'ready' && Array.isArray(staticChainPlan.actions) && staticChainPlan.actions.length) {
      return {
        insertedAction: staticChainPlan.actions[0],
        draftActions: [...actionDrafts.value, ...staticChainPlan.actions],
      };
    }
    return null;
  }
  if (entry.type === 'skill' || entry.type === 'kiboEvent') {
    const characterId = lane.characterId ?? cnPlanningActiveHero.value?.characterId;
    if (characterId == null) return null;
    const inserted = createCnPlanningActionDraft({
      id: 'cn-drag-insert',
      catalog: cnPlanningSource.value.catalog,
      characterId,
      skillId: entry.skillId,
      startMs: snappedStartMs,
      normalInputMode: entry.normalAttackMode === 'single' ? 'tap' : null,
    });
    return {
      insertedAction: inserted,
      draftActions: [...actionDrafts.value, inserted],
    };
  }
  return null;
}

function updateActionLibraryDrop(state) {
  const hoveredLaneId = timelineLaneIdAtPointer(state);
  const isInstantCnEntryDrag = isCnPlanning.value && state.kind === 'entry';
  state.targetLaneId = isInstantCnEntryDrag
    ? resolveCnMagneticDropLaneId(state, hoveredLaneId, state)
    : resolveLibraryDropLaneId(state, hoveredLaneId);
  const dropPosition = state.targetLaneId
    ? resolveActionLibraryEntryDropPosition(state, state.targetLaneId, state.clientX, { altKey: Boolean(state.altKey) })
    : { startMs: 0, handoffGuide: null, handoffExtraPoints: [], handoffSnap: null };
  const startMs = dropPosition.startMs;
  const isStaticChainEntryDrag = Boolean(
    cnStaticFirstPlanning.value &&
    isInstantCnEntryDrag &&
    state.targetLaneId &&
    state.entry?.normalAttackMode === 'chain'
  );
  const staticChainPreviewIds = isStaticChainEntryDrag
    ? Array.from(
        { length: Math.max(1, cnPlanningNormalChainDefinition.value?.maxInputs ?? 12) },
        (_, i) => (i ? `cn-drag-insert-${i + 1}` : 'cn-drag-insert'),
      )
    : null;
  const staticChainPlan = isStaticChainEntryDrag
    ? resolveCnStaticNormalChainContext({
        startMs: snapCnPlanningInputMs(startMs),
        skillId: state.entry.skillId,
        ids: staticChainPreviewIds,
        autoStart: false,
      })
    : null;
  state.staticNormalChainPlan = isStaticChainEntryDrag
    ? {
        inputKey: cnTimelineInputKey.value,
        laneId: state.targetLaneId,
        startMs: snapCnPlanningInputMs(startMs),
        skillId: Number(state.entry.skillId),
        plan: staticChainPlan,
      }
    : null;
  const staticChainSpanMs = resolveCnStaticNormalChainSpanMs(staticChainPlan);
  const presentationHint = isInstantCnEntryDrag && state.targetLaneId
    ? resolveCnLibraryEntryPresentationHint(state.entry, state.targetLaneId, startMs)
    : null;
  const derivedDisplay = presentationHint?.display ?? null;
  const effectiveDurationMs =
    Number.isFinite(staticChainSpanMs) && staticChainSpanMs > 0
      ? staticChainSpanMs
      : (Number.isFinite(presentationHint?.bestCutoffDeltaMs) && presentationHint.bestCutoffDeltaMs > 0
          ? presentationHint.bestCutoffDeltaMs
          : (Number.isFinite(presentationHint?.naturalDurationMs) && presentationHint.naturalDurationMs > 0
              ? presentationHint.naturalDurationMs
              : (state.estimatedDurationMs ?? 0)));
  const effectiveLabel =
    derivedDisplay?.variantKey === 'dodge-attack'
      ? '闪A'
      : (derivedDisplay?.variantName || (state.fragment?.name ?? state.entry?.label ?? ''));
  const instantPlacementStatus =
    staticChainPlan?.status === 'blocked'
      ? 'blocked'
      : (staticChainPlan?.status === 'ready' ? 'ready' : '');
  const instantPlacementError =
    staticChainPlan?.status === 'blocked'
      ? (staticChainPlan.reason || (
          Number.isFinite(staticChainPlan.nextReadyMs)
            ? `当前时点不可起手；下个可用时点为 ${(staticChainPlan.nextReadyMs / 1000).toFixed(2)}s`
            : '当前时点不可插入整段普攻'
        ))
      : '';
  if (isInstantCnEntryDrag) {
    // 0ms synchronous magnetic ghost preview: never trigger Worker simulation during library drag.
    cancelCnQuietCalculation({ terminateActive: cnStaticFirstPlanning.value });
    cancelActionLibraryPlacementPreviewFrame();
    state.previewKey = '';
    state.pendingPreview = null;
    if (state.targetLaneId) {
      const insertDraft = resolveCnLibraryDragInsertedAction(state.entry, state.targetLaneId, startMs, staticChainPlan);
      if (insertDraft) {
        scheduleCnDragLiveProjection({
          kind: 'insert',
          movedActionIds: [],
          deltaMs: 0,
          insertedAction: insertDraft.insertedAction,
          draftActions: insertDraft.draftActions,
          observationMs: timelineDurationMs.value,
        });
      } else {
        clearCnDragLiveProjection();
      }
    } else {
      clearCnDragLiveProjection();
    }
  } else {
    const previewKey = createActionLibraryPlacementPreviewKey({
      laneId: state.targetLaneId,
      startMs,
    });
    if (state.targetLaneId && previewKey !== state.previewKey) {
      scheduleActionLibraryPlacementPreview(
        state,
        previewKey,
        state.kind === 'fragment'
          ? {
              kind: 'fragment',
              fragment: state.fragment,
              laneId: state.targetLaneId,
              startMs,
            }
          : {
              kind: 'insert',
              entry: state.entry,
              laneId: state.targetLaneId,
              startMs,
            }
      );
    } else if (!state.targetLaneId) {
      state.previewKey = '';
      state.pendingPreview = null;
      cancelActionLibraryPlacementPreviewFrame();
      clearActionPlacementPreview();
    }
  }
  actionLibraryTimelineEntryDrag.value = {
    entry: state.entry ?? null,
    fragmentId: state.fragment?.id ?? null,
    label: effectiveLabel,
    display: derivedDisplay,
    presentationHint,
    chainSegmentCount: staticChainPlan?.status === 'ready' ? staticChainPlan.actions.length : 0,
    ownerName: state.ownerName ?? '',
    slotColorVar: state.slotColorVar ?? '--slot-a',
    estimatedDurationMs: effectiveDurationMs,
    active: true,
    sourceActorId: state.sourceActorId,
    hoveredLaneId,
    clientX: state.clientX,
    clientY: state.clientY,
    targetLaneId: state.targetLaneId,
    startMs,
    altKey: Boolean(state.altKey),
    handoffGuide: dropPosition.handoffGuide,
    handoffExtraPoints: dropPosition.handoffExtraPoints ?? [],
    handoffSnap: dropPosition.handoffSnap,
    placementStatus: isInstantCnEntryDrag ? instantPlacementStatus : (actionPlacementPreview.value?.proposal?.status ?? ''),
    placementError: isInstantCnEntryDrag ? instantPlacementError : '',
  };
}

function completeActionLibraryEntryPointerDrag(event) {
  const state = actionLibraryEntryPointerState;
  if (!state || Number(event.pointerId) !== state.pointerId) {
    return;
  }
  const hoveredAtRelease = state.active ? timelineLaneIdAtPointer(event) : '';
  const releaseLaneId = state.active
    ? (isCnPlanning.value && state.kind === 'entry'
      ? resolveCnMagneticDropLaneId(state, hoveredAtRelease, event)
      : resolveLibraryDropLaneId(state, hoveredAtRelease))
    : '';
  const targetLaneId = releaseLaneId || (state.active && !isCnPlanning.value ? state.targetLaneId : '');
  const entry = state.entry;
  const fragment = state.fragment;
  const dropPosition = targetLaneId
    ? resolveActionLibraryEntryDropPosition(state, targetLaneId, event.clientX, { altKey: Boolean(event.altKey) })
    : { startMs: 0 };
  const startMs = dropPosition.startMs;
  const preservedLiveFrame = targetLaneId && cnAutoCalc.value ? cnDragLiveFrame.value : null;
  if (state.active) {
    event.preventDefault();
  }
  cnGestureEpoch.value += 1;
  cancelActionLibraryEntryPointerDrag({ keepBridge: Boolean(preservedLiveFrame) });
  if (targetLaneId) {
    if (state.kind === 'fragment') {
      insertTimelineFragment(fragment.id, { targetStartMs: startMs });
    } else {
      insertTimelineEntry({ entry, laneId: targetLaneId, startMs });
    }
    if (preservedLiveFrame && cnAutoCalc.value) {
      cnDragLiveBridgeFrame.value = preservedLiveFrame;
      cnDragLiveBridgeKey.value = cnTimelineInputKey.value;
    } else {
      clearCnDragLiveBridge();
    }
  }
}

// A pointer released back over its button can still dispatch a click after a drag or Esc.
function suppressLibraryDragClick(event) {
  if (!event.detail || consumedLibraryPointerId == null ||
      (event.pointerId != null && event.pointerId !== consumedLibraryPointerId)) return;
  consumedLibraryPointerId = null;
  event.preventDefault();
  event.stopPropagation();
}

function cancelActionLibraryEntryPointerDrag({ keepBridge = false } = {}) {
  cancelActionLibraryPlacementPreviewFrame();
  clearCnDragLiveProjection({ keepBridge });
  actionLibraryPreviewRequestSequence += 1;
  actionLibraryEntryPointerState = null;
  actionLibraryTimelineEntryDrag.value = null;
  clearActionPlacementPreview();
  window?.removeEventListener?.(
    'pointermove',
    handleActionLibraryEntryPointerMove
  );
  window?.removeEventListener?.(
    'pointerup',
    completeActionLibraryEntryPointerDrag
  );
  window?.removeEventListener?.(
    'pointercancel',
    cancelActionLibraryEntryPointerDrag
  );
  window?.removeEventListener?.('keydown', handleActionLibraryDragModifierKey);
  window?.removeEventListener?.('keyup', handleActionLibraryDragModifierKey);
  window?.removeEventListener?.('blur', handleActionLibraryDragWindowBlur);
}

function scheduleActionLibraryPlacementPreview(state, previewKey, payload) {
  state.pendingPreview = { previewKey, payload };
  if (actionLibraryPreviewAnimationFrameId !== null) {
    return;
  }
  const flush = () => {
    actionLibraryPreviewAnimationFrameId = null;
    actionLibraryPreviewAnimationFrameUsesTimeout = false;
    if (actionLibraryEntryPointerState !== state) {
      return;
    }
    const pendingPreview = state.pendingPreview;
    state.pendingPreview = null;
    if (!pendingPreview || pendingPreview.previewKey === state.previewKey) {
      return;
    }
    state.previewKey = pendingPreview.previewKey;
    void previewActionPlacement(pendingPreview.payload);
  };
  if (typeof window?.requestAnimationFrame === 'function') {
    actionLibraryPreviewAnimationFrameId = window.requestAnimationFrame(flush);
    return;
  }
  actionLibraryPreviewAnimationFrameUsesTimeout = true;
  actionLibraryPreviewAnimationFrameId = window?.setTimeout?.(flush, 0);
}

function cancelActionLibraryPlacementPreviewFrame() {
  if (actionLibraryPreviewAnimationFrameId === null) {
    return;
  }
  if (actionLibraryPreviewAnimationFrameUsesTimeout) {
    window?.clearTimeout?.(actionLibraryPreviewAnimationFrameId);
  } else {
    window?.cancelAnimationFrame?.(actionLibraryPreviewAnimationFrameId);
  }
  actionLibraryPreviewAnimationFrameId = null;
  actionLibraryPreviewAnimationFrameUsesTimeout = false;
}

function createActionLibraryPlacementPreviewKey({ laneId, startMs }) {
  return [
    getWorkbenchProjectIdentity(project.value),
    actionPlacementMode.value,
    runtimeDiagnosticsRevision.value,
    kiboActionCatalogLoaded.value ? 1 : 0,
    laneId,
    startMs,
  ].join(':');
}

function getWorkbenchProjectIdentity(projectSnapshot) {
  if (!projectSnapshot || typeof projectSnapshot !== 'object') {
    return 0;
  }
  if (!workbenchProjectIdentityByProject.has(projectSnapshot)) {
    workbenchProjectIdentityByProject.set(
      projectSnapshot,
      nextWorkbenchProjectIdentity++
    );
  }
  return workbenchProjectIdentityByProject.get(projectSnapshot);
}

function timelineLaneIdAtPointer({ clientX, clientY }) {
  if (typeof document?.elementFromPoint !== 'function') return '';
  return document.elementFromPoint(clientX, clientY)
    ?.closest('[data-testid="workbench-timeline-row"]')?.dataset.laneId ?? '';
}

function resolveLibraryDropLaneId(state, laneId) {
  const lane = resolveWorkbenchTimelineLaneTarget(laneId);
  if (!lane) return '';
  if (state.kind === 'entry') {
    const allowed = isCnPlanning.value
      ? state.sourceActorId === cnPlanningLibraryActorId.value && canDropCnPlanningEntry(state.entry, lane, state.sourceActorId)
      : isWorkbenchTimelineEntryAllowedInLane(state.entry, lane);
    return allowed ? laneId : '';
  }
  const acceptsFragment = state.fragment.actions.some(action => {
    if (action.lane.kind !== lane.kind) {
      return false;
    }
    return lane.characterId == null
      ? action.lane.kind === WORKBENCH_TIMELINE_LANE_KINDS.ENEMY_EVENT
      : Number(action.source.actorCharacterId) === Number(lane.characterId);
  });
  return acceptsFragment ? laneId : '';
}

function resolveActionLibraryEntryDropTime(laneId, clientX) {
  const laneElement = workbenchRoot.value?.querySelector?.(
    `[data-testid="workbench-timeline-row"][data-lane-id="${laneId}"]`
  );
  const rect = laneElement?.getBoundingClientRect?.();
  if (!rect?.width) {
    return 0;
  }
  const ratio = clampNumber((Number(clientX) - rect.left) / rect.width, 0, 1);
  const durationMs = Number(project.value.time.durationMs) || 0;
  if(isCnPlanning.value)return clampNumber(snapCnPlanningInputMs(ratio*durationMs),0,Math.max(0,durationMs-CN_PLANNING_INPUT_STEP_MS));
  return clampNumber(
    snapMsToFrame(ratio * durationMs),
    0,
    Math.max(0, durationMs - frameToMs(1))
  );
}

async function ensureWorkbenchKiboActionCatalog() {
  if (!kiboActionCatalogLoaded.value) {
    const { loadWorkbenchKiboActionCatalog } =
      await import('../data/workbenchKiboActionCatalog');
    const catalog = await loadWorkbenchKiboActionCatalog();
    kiboActionsById.value = new Map(
      catalog.items.map(item => [Number(item.kiboId), item.actions ?? []])
    );
    kiboActionCatalogLoaded.value = true;
  }
}

function startLegacyMechanicsLoad() {
  if (isCnPlanning.value) return;
  void loadVerifiedCombatMechanicsPackage()
    .then(() => {
      if (!isCnPlanning.value) migrateLegacyNormalAttackDrafts();
      runtimeDiagnosticsRevision.value += 1;
    })
    .catch(() => {
      runtimeDiagnosticsRevision.value += 1;
    });
}

watch(() => cnRecoveredReplay.value?.captureId, async (id, previousId, onCleanup) => {
  if (id || previousId) {
    cnReviewEnabled.value = Boolean(id);
    cnTimelineReviewIds.value = [];
  }
  if (!id) { cnRecoveredRecord.value = null; return; }
  if (cnRecoveredRecord.value?.id === id) return;
  cnRecoveredRecord.value = null;
  let current = true;
  onCleanup(() => { current = false; });
  try {
    const { loadCnRecoveredBattle } = await import('../domain/cnRecoveredBattleStorage');
    const log = await loadCnRecoveredBattle(id);
    if (current && log) cnRecoveredRecord.value = { id, log };
  } catch { /* The editable axis remains available when local evidence storage is unavailable. */ }
}, { immediate: true });

watch([()=>isCnPlanning.value,()=>cnRecoveredReplay.value?.captureId,()=>isCnPlanning.value?cnTimelineInputKey.value:'',()=>isCnPlanning.value&&!cnRecoveredReplay.value&&cnPlanningCalculationSupport.value.supported,cnNormalChainRunning],()=>{
  clearCnPlanningMovePreview();
  if (actionLibraryEntryPointerState?.active && actionLibraryEntryPointerState.kind === 'entry') {
    actionLibraryEntryPointerState.staticNormalChainPlan = null;
    updateActionLibraryDrop(actionLibraryEntryPointerState);
  }
  cancelCnTimelinePreview();
  if(!isCnPlanning.value||!actionDrafts.value.length){cnTimelineStatus.value='idle';return;}
  if(cnRecoveredReplay.value){cnTimelineStatus.value='ready';cnTimelineError.value='';return;}
  if(!cnPlanningCalculationSupport.value.supported){cnTimelineStatus.value='blocked';cnTimelineError.value='';return;}
  if(cnStaticFirstPlanning.value){
    cancelCnQuietCalculation({ terminateActive: true, clearTimer: false });
    cnFullReportError.value = '';
    cnTimelineError.value = '';
    cnTimelineStatus.value = cnTimelineReportKey.value === cnTimelineInputKey.value ? 'ready' : 'idle';
    return;
  }
  if(cnTimelineReportKey.value===cnTimelineInputKey.value){cnTimelineStatus.value='ready';return;}
  if(cnNormalChainRunning.value||cnHandoffVerifyRunning.value||typeof Worker!=='function')return;
  cnTimelineStatus.value='running';cnTimelineError.value='';
  cnTimelineTimer=setTimeout(updateCnTimelinePreview,0);
},{immediate:true});

function flushCnAppendCompletionsIfIdle() {
  if (cnAppendQueue.value.length || cnNormalChainRunning.value || cnHandoffVerifyRunning.value) return;
  const completions = [...cnAppendCompletion];
  cnAppendCompletion.clear();
  for (const complete of completions) complete();
}

function buildCnTimelineObserveQueries(prefixActions) {
  if (!prefixActions?.length) return [];
  const semantic = prefixActions
    .filter(a => a && !a.sourceTriggeredFragment && !a.derivedReadonly && !a.nativePetAi)
    .slice()
    .sort((a, b) => a.startMs - b.startMs);
  if (!semantic.length) return [];
  const lastSwitch = semantic.findLastIndex(a => a.type === 'switch');
  const fgCharId = lastSwitch >= 0
    ? Number(semantic[lastSwitch].targetCharacterId)
    : Number(cnPlanningSwitchPlan.value.initialCharacterId ?? semantic[0]?.actorCharacterId ?? cnPlanningActors.value[0]?.characterId);
  const hero = (cnPlanningSource.value?.heroes ?? []).find(h => Number(h.characterId) === fgCharId);
  if (!hero?.actions?.length) return [];
  const wantedKinds = ['ultimate', 'star-skill', 'normal-attack', 'charged-attack'];
  const queries = [];
  const seenSkills = new Set();
  for (const kind of wantedKinds) {
    const heroAction = hero.actions.find(a => a.actionKind === kind && Number.isSafeInteger(Number(a.skillId)));
    const skillId = Number(heroAction?.skillId);
    if (!heroAction || seenSkills.has(skillId)) continue;
    seenSkills.add(skillId);
    const query = buildCnHandoffQuery({
      actions: semantic,
      type: 'skill',
      actionKind: heroAction.actionKind,
      inputType: heroAction.inputType,
      skillId,
      actorCharacterId: fgCharId,
    });
    if (query) queries.push(query);
  }
  return queries;
}

watch(cnActiveHandoffGuides, () => {
  if (actionLibraryEntryPointerState?.active && actionLibraryEntryPointerState.kind === 'entry') {
    updateActionLibraryDrop(actionLibraryEntryPointerState);
  }
});

watch(cnHandoffContextKey, nextKey => {
  if (cnVerifiedHandoffGuides.value.contextKey && cnVerifiedHandoffGuides.value.contextKey !== nextKey) {
    cnVerifiedHandoffGuides.value = { contextKey: '', buckets: new Map() };
  }
});

async function verifyCnHandoffAndCommitQueuedRequest(request, query) {
  const sequence = ++cnHandoffVerifySequence;
  const key = cnTimelineInputKey.value;
  const contextKey = cnHandoffContextKey.value;
  const actionsSig = cnHandoffActionsSignature(actionDrafts.value);
  const scenarioId = scenarioWorkspace.value.activeScenarioId;
  cnHandoffVerifyRunning.value = true;
  let handoffFallbackNote = '';
  try {
    const { options } = prepareCnPlanningInputSnapshot();
    const client = await getCnPlanningWorker();
    if (sequence !== cnHandoffVerifySequence || key !== cnTimelineInputKey.value || scenarioId !== scenarioWorkspace.value.activeScenarioId) return;
    cnHandoffVerifyJob = client.verifyHandoff(options, '衔接时点核验', {
      bossScope: IS_CN_BOSS_RELEASE,
      query,
    });
    const report = await cnHandoffVerifyJob.promise;
    if (sequence !== cnHandoffVerifySequence || key !== cnTimelineInputKey.value || scenarioId !== scenarioWorkspace.value.activeScenarioId) return;
    if (Array.isArray(report?.handoffGuides) && report.handoffGuides.length) {
      mergeCnVerifiedHandoffGuides(key, report.handoffGuides, { contextKey, actionsSig });
    }
  } catch (error) {
    if (sequence !== cnHandoffVerifySequence) return;
    if (error?.name === 'AbortError') return;
    handoffFallbackNote = error?.code === 'CN_HANDOFF_VERIFICATION_UNAVAILABLE'
      ? '当前版本暂不支持自动衔接核验，已按自然停点保守落点'
      : '衔接核验暂未就绪，已按自然停点保守落点';
  } finally {
    if (sequence === cnHandoffVerifySequence) {
      cnHandoffVerifyJob = null;
      cnHandoffVerifyRunning.value = false;
    }
  }
  if (sequence !== cnHandoffVerifySequence || key !== cnTimelineInputKey.value || scenarioId !== scenarioWorkspace.value.activeScenarioId) return;
  const commitOptions = {
    queuedAppend: true,
    handoffVerifiedAttempted: true,
    ...(handoffFallbackNote ? { handoffFallbackNote } : {}),
  };
  const committed = request.kind === 'switch'
    ? addSwitchAction({ ...request.options, ...commitOptions })
    : addCnPlanningAction(request.entry, commitOptions);
  if (!committed) {
    cancelCnPlanningAppends({ preserveStatus: true });
    return;
  }
  flushCnAppendCompletionsIfIdle();
}

watch([cnTimelineStatus,cnTimelineReportKey,cnTimelineInputKey,()=>cnAppendQueue.value.length,cnNormalChainRunning,cnHandoffVerifyRunning],()=>{
  if(cnNormalChainRunning.value||cnHandoffVerifyRunning.value)return;
  if(!cnAppendQueue.value.length){flushCnAppendCompletionsIfIdle();return;}
  if(cnTimelineStatus.value==='blocked'){
    const count=cnAppendQueue.value.length;cancelCnPlanningAppends();
    draftStatus.value=`当前轴未通过，已停止剩余 ${count} 条追加；请修复当前输入。`;return;
  }
  if(!cnStaticFirstPlanning.value&&(cnTimelineReportKey.value!==cnTimelineInputKey.value||cnTimelineStatus.value!=='ready'))return;
  const [request,...rest]=cnAppendQueue.value;
  cnAppendQueue.value=rest;
  if(request.scenarioId!==scenarioWorkspace.value.activeScenarioId){
    cancelCnPlanningAppends();return;
  }
  if(request.kind==='switch'){
    if(!cnStaticFirstPlanning.value){
      const query=actionDrafts.value.length?resolveCnSwitchAppendQuery(request.options):null;
      const settledGuide=query?resolveCnPreferredHandoffGuide(query):null;
      if(query&&!isCnHandoffGuideSettled(settledGuide)&&typeof Worker==='function'&&cnPlanningCalculationSupport.value.supported){
        void verifyCnHandoffAndCommitQueuedRequest(request,query);
        return;
      }
    }
    if(!addSwitchAction({...request.options,queuedAppend:true,handoffVerifiedAttempted:true})){
      cancelCnPlanningAppends({preserveStatus:true});return;
    }
    flushCnAppendCompletionsIfIdle();
    return;
  }
  if(request.characterId!==cnPlanningActiveHero.value?.characterId){
    cancelCnPlanningAppends();return;
  }
  const isNormalChain=request.entry?.normalAttackMode==='chain'&&request.entry?.skillId===cnPlanningNormalChainDefinition.value?.entrySkillId;
  if(!cnStaticFirstPlanning.value&&!isNormalChain&&actionDrafts.value.length&&typeof Worker==='function'&&cnPlanningCalculationSupport.value.supported){
    const query=resolveCnActionAppendQuery(request.entry);
    const settledGuide=query?resolveCnPreferredHandoffGuide(query):null;
    if(query&&!isCnHandoffGuideSettled(settledGuide)){
      void verifyCnHandoffAndCommitQueuedRequest(request,query);
      return;
    }
  }
  if(!addCnPlanningAction(request.entry,{queuedAppend:true,handoffVerifiedAttempted:true})){
    cancelCnPlanningAppends({preserveStatus:true});return;
  }
  flushCnAppendCompletionsIfIdle();
},{flush:'post'});

watch([isCnPlanning,cnPlanningActions],()=>{
  if(!isCnPlanning.value)return;
  // Autonomous follow-ups can continue to the end of every observation.
  // Their display duration must never feed back into the next calculation window.
  const finiteActions=cnPlanningActions.value.filter(action=>action.actionKind!=='pet-response'&&
    !(action.type==='kiboEvent'&&action.completion?.status==='unverified'));
  const endMs=Math.max(0,...finiteActions.map(action=>action.startMs+Math.max(CN_PLANNING_INPUT_STEP_MS,action.durationMs)));
  if(endMs<=timelineDurationMs.value)return;
  // Fit the editor viewport only; this does not extend the core's supported
  // observation window or write derived action durations into the draft.
  timelineDurationMs.value=WORKBENCH_TIMELINE_DURATION_OPTIONS_MS.find(value=>value>=endMs)??Math.ceil(endMs/30000)*30000;
},{flush:'post'});

onMounted(() => {
  installWorkbenchPerformanceInstrumentation(window);
  if(!isCnPlanning.value)void ensureWorkbenchKiboActionCatalog().catch(() => {});
  void getWorkbenchLayoutApi().then(layoutApi => {
    workbenchLayout.value =
      layoutApi.loadWorkbenchLayoutState(getLocalStorage());
  });
  window?.addEventListener?.('keydown', handleWorkbenchKeyboardShortcut);
  window?.addEventListener?.('hashchange', handleWorkbenchHashChange);
  refreshWorkbenchPresetLibrary();
  refreshWorkbenchTimelineFragmentLibrary();
  openWorkbenchPresetLibraryFromUrl();
  if (applySharedProjectFromUrl()) {
    return;
  }

  const draft = loadWorkbenchDraft(getLocalStorage());
  if (IS_CN_BOSS_RELEASE && draft?.cnPlanning?.mode !== CN_PLANNING_MODE) {
    if (draft) draftStatus.value = '当前为固定 Boss 方案，历史草稿已保留';
    return;
  }
  if (!draft) {
    startLegacyMechanicsLoad();
    return;
  }
  if (draft.cnPlanning?.mode === CN_PLANNING_MODE) {
    const source = resolveCnPlanningSource(draft.cnPlanning);
    applyDraftState(draft);
    requestCnInitialFullCalculationIfNeeded();
    draftStatus.value = source.status === 'ready' ? `已恢复${cnPlanningVersionLabel.value}规划草稿` : `已恢复草稿但${source.issues.join('；')}`;
    return;
  }
  startLegacyMechanicsLoad();
  const compatibility = createWorkbenchProfileCompatibilityReport(draft);
  if (!compatibility.importAllowed) {
    draftStatus.value = '本地草稿机制配置不兼容';
    return;
  }
  const gameDataCompatibility = getWorkbenchGameDataCompatibilityReport(draft);
  if (!gameDataCompatibility.importAllowed) {
    draftStatus.value = '本地草稿游戏数据不兼容';
    return;
  }

  applyDraftState(draft);
  draftStatus.value = '已恢复草稿';
  if (draft.runtimeSampleCaptures?.length) {
    void ensureRuntimeDiagnosticsLoaded();
  }
});
watch(() => isCnPlanning.value ? cnTimelineInputKey.value : '', () => {
  cnFullReportError.value = '';
  cnTimelineReviewIds.value = [];
  if (cnInspectorMode.value === 'review') closeCnInspector({ restoreFocus: false });
  if (
    cnCombatReport.value &&
    cnReportRecomputed.value &&
    cnCombatReportKey.value &&
    !cnRecoveredReplay.value &&
    cnCombatReportKey.value !== cnTimelineInputKey.value &&
    actionDrafts.value.length > 0 &&
    cnPlanningCalculationSupport.value.supported &&
    typeof Worker === 'function'
  ) {
    void runCnPlanningCalculation({ openReport: 'if-open', quiet: false });
  }
});
watch(cnFullResultReport, report => {
  if (report && cnCombatReport.value && cnReportRecomputed.value && cnCombatReportKey.value) {
    cnCombatReport.value = report;
    cnCombatReportKey.value = cnTimelineReportKey.value;
  }
});
watch(
  [
    cnCompactWorkbench,
    () => (cnCompactWorkbench.value ? cnDisplayFullReport.value : null),
    () => (cnCompactWorkbench.value ? cnRetainedDisplayReport.value : null),
    () => Boolean(cnMovePreview.value?.active),
  ],
  ([compact, displayReport, retainedReport, dragActive]) => {
    if (!compact) {
      cnSettledDisplayReport.value = null;
      cnHitOriginGraphSession.value = null;
      return;
    }
    if (dragActive) return;
    const nextReport = displayReport ?? retainedReport ?? null;
    if (nextReport !== cnSettledDisplayReport.value && cnHitOriginGraphSession.value?.origin === 'panel') {
      cnHitOriginGraphSession.value = null;
    }
    cnSettledDisplayReport.value = nextReport;
  },
  { immediate: true }
);
watch(
  [
    cnCompactWorkbench,
    cnStaticFirstPlanning,
    cnTimelineStatus,
    cnTimelineReportKey,
    cnTimelineInputKey,
    () => cnTimelineReport.value?.kind,
    cnEditOverlayKey,
    () => cnEditOverlay.value?.kind,
    () => cnRecoveredReplay.value?.captureId,
    cnCalculationRunning,
    cnFullReportRefreshing,
    cnNormalChainRunning,
    cnHandoffVerifyRunning,
    () => cnAppendQueue.value.length,
    () => Boolean(cnMovePreview.value),
    () => Boolean(actionLibraryTimelineEntryDrag.value?.active),
    cnFullReportError,
    cnAutoCalc,
    cnPendingInitialFullCalc,
    () => actionDrafts.value.length,
    () => cnCompactWorkbench.value && !cnRecoveredReplay.value && cnPlanningCalculationSupport.value.supported,
  ],
  ([
    compact,
    staticFirst,
    status,
    reportKey,
    inputKey,
    kind,
    editOverlayKey,
    editOverlayKind,
    recoveredId,
    calcRunning,
    quietRefreshing,
    chainRunning,
    verifyRunning,
    appendLen,
    previewing,
    libraryDragging,
    fullErr,
    autoCalc,
    pendingInitial,
    draftLen,
    supported,
  ]) => {
    clearTimeout(cnAutoFullTimer);
    cnAutoFullTimer = null;
    if (previewing || libraryDragging || appendLen > 0 || verifyRunning) {
      cancelCnQuietCalculation({ terminateActive: staticFirst });
      return;
    }
    if (!compact || recoveredId || calcRunning || quietRefreshing || chainRunning || fullErr) return;
    if (staticFirst) {
      if (
        (reportKey === inputKey && (kind === 'cn-headless-result-report' || kind === 'cn-edit-fast-report')) ||
        (editOverlayKey === inputKey && editOverlayKind === 'cn-edit-overlay')
      ) {
        if (pendingInitial) cnPendingInitialFullCalc.value = false;
        return;
      }
    } else {
      if (status !== 'ready' || reportKey !== inputKey || kind === 'cn-headless-result-report' || kind === 'cn-edit-fast-report') return;
    }
    if (!draftLen || !supported || typeof Worker !== 'function') return;
    if (pendingInitial) {
      cnAutoFullTimer = setTimeout(() => {
        cnAutoFullTimer = null;
        cnPendingInitialFullCalc.value = false;
        if (
          cnMovePreview.value?.active ||
          actionLibraryTimelineEntryDrag.value?.active ||
          cnAppendQueue.value.length ||
          cnNormalChainRunning.value ||
          cnHandoffVerifyRunning.value ||
          cnCalculationRunning.value ||
          cnFullReportRefreshing.value ||
          !actionDrafts.value.length ||
          Boolean(cnRecoveredReplay.value)
        ) {
          return;
        }
        void runCnPlanningCalculation({ openReport: false, quiet: true });
      }, 120);
      return;
    }
    if (!autoCalc) return;
    cnAutoFullTimer = setTimeout(() => {
      cnAutoFullTimer = null;
      if (
        cnMovePreview.value?.active ||
        actionLibraryTimelineEntryDrag.value?.active ||
        cnAppendQueue.value.length ||
        cnNormalChainRunning.value ||
        cnHandoffVerifyRunning.value ||
        cnCalculationRunning.value ||
        cnFullReportRefreshing.value ||
        !actionDrafts.value.length ||
        Boolean(cnRecoveredReplay.value)
      ) {
        return;
      }
      void runCnPlanningCalculation({
        openReport: false,
        quiet: true,
        resultMode: staticFirst ? 'edit-fast' : 'full',
      });
    }, staticFirst ? 450 : 1200);
  },
  { immediate: true }
);

watch(() => actionDrafts.value.length, len => {
  if (!len) {
    clearCnDragLiveProjection();
    cnFullReportError.value = '';
    cnFocusItem.value = null;
    cnLastFullResultReport.value = null;
    cnLastFullResultCritKey.value = '';
    clearCnEditOverlay();
  }
});

watch(() => scenarioWorkspace.value.activeScenarioId, () => {
  cnGestureEpoch.value += 1;
  clearCnDragLiveProjection();
  cnTeamSlotNotice.value = '';
  clearCnPlanningActionNotice();
  cnFullReportError.value = '';
  cnFocusItem.value = null;
  clearCnEditOverlay();
  cnHitOriginGraphSession.value = null;
  cnReportRevisionEpoch.value += 1;
  cnLastFullResultReport.value = null;
  cnLastFullResultCritKey.value = '';
  closeCnDirectLoadoutModal();
  closeCnInspector({ restoreFocus: false });
});

onBeforeUnmount(() => {
  clearTimeout(cnAutoFullTimer);
  cnAutoFullTimer = null;
  clearCnDragLiveProjection();
  clearCnPlanningActionNotice();
  cancelCnPlanningAppends();
  workbenchFileImportSequence++;
  cancelCnCalculation();
  cancelCnTimelinePreview();
  cnMovePreviewController.dispose();
  cnPlanningWorkerDisposed=true;cnPlanningWorker?.dispose();cnPlanningWorker=null;
  cnGesturePlanningWorker?.dispose();cnGesturePlanningWorker=null;
  pauseTimelinePlayback();
  endWorkbenchLayoutResize();
  cancelActionLibraryEntryPointerDrag();
  window?.removeEventListener?.('keydown', handleWorkbenchKeyboardShortcut);
  window?.removeEventListener?.('hashchange', handleWorkbenchHashChange);
});

function handleWorkbenchHashChange() {
  if (!applySharedProjectFromUrl()) {
    openWorkbenchPresetLibraryFromUrl();
  }
}

function openLoadoutPicker(request = {}) {
  loadoutPickerRequest.value = {
    ...request,
    selectedId: Number(request.selectedId) || null,
  };
}

function closeLoadoutPicker() {
  loadoutPickerRequest.value = null;
}

function installLoadoutDetailCatalog(catalog) {
  loadoutDetailCatalog.value = catalog;
}

function applyLoadoutPickerSelection(selectedId) {
  const request = loadoutPickerRequest.value;
  if (!request) return;
  const normalizedId = Number(selectedId) || null;
  closeLoadoutPicker();

  if (request.kind === 'character') {
    updateTeamSlot({
      slotId: request.slotId,
      characterId: normalizedId,
    });
    return;
  }
  if (request.kind === 'enemy') {
    updateSelection({ enemyId: normalizedId });
    return;
  }
  if (request.kind === 'kibo') {
    updateActorConfig({
      characterId: request.characterId,
      loadout: {
        kiboId: normalizedId,
        kiboConfig: structuredClone(DEFAULT_WORKBENCH_KIBO_CONFIG),
      },
    });
    return;
  }
  if (request.kind === 'soulessence') {
    updateActorConfig({
      characterId: request.characterId,
      loadout: {
        soulessenceId: normalizedId,
        soulessenceLevel: null,
        soulessenceRank: null,
      },
    });
    return;
  }
  if (request.kind === 'equipment') {
    updateActorConfig({
      characterId: request.characterId,
      loadout: {
        equipment: {
          [request.slotKey]: normalizedId,
        },
        equipmentLevels: {
          [request.slotKey]: null,
        },
      },
    });
  }
}

function updateTeamSlot({ slotId, characterId } = {}) {
  const slotIndex = teamSlots.value.findIndex(slot => slot.slotId === slotId);
  const nextCharacterId = Number(characterId);
  const nextCharacter = workbenchSeed.gameData.characters.find(
    character => Number(character.id) === nextCharacterId
  );
  if (slotIndex < 0 || !nextCharacter) {
    return;
  }

  const previousCharacterId = Number(teamSlots.value[slotIndex]?.characterId);
  if (previousCharacterId === nextCharacterId) {
    return;
  }

  const nextTeamSlots = teamSlots.value.map(slot => ({ ...slot }));
  const occupiedSlotIndex = nextTeamSlots.findIndex(
    (slot, index) =>
      index !== slotIndex && Number(slot.characterId) === nextCharacterId
  );
  nextTeamSlots[slotIndex].characterId = nextCharacterId;
  if (occupiedSlotIndex >= 0) {
    nextTeamSlots[occupiedSlotIndex].characterId = previousCharacterId;
  }
  const normalizedTeamSlots = normalizeWorkbenchTeamSlots(
    nextTeamSlots,
    selection.value
  );

  updateSelection(
    {
      characterId: normalizedTeamSlots[0].characterId,
      secondaryCharacterId: normalizedTeamSlots[1].characterId,
    },
    {
      teamSlots: normalizedTeamSlots,
    }
  );
}

function updateSelection(patch, options = {}) {
  recordWorkbenchHistorySnapshot();
  const previousSelection = selection.value;
  const previousTeamSlots = normalizeWorkbenchTeamSlots(
    teamSlots.value,
    previousSelection
  );
  const characterChanged =
    patch.characterId != null &&
    Number(patch.characterId) !== Number(selection.value.characterId);
  const secondaryCharacterChanged =
    patch.secondaryCharacterId != null &&
    Number(patch.secondaryCharacterId) !==
      Number(selection.value.secondaryCharacterId);
  const nextSelection = normalizeWorkbenchSelection(
    {
      ...selection.value,
      ...patch,
    },
    options.teamSlots
  );
  selection.value = nextSelection;
  if (characterChanged || secondaryCharacterChanged || options.teamSlots) {
    teamSlots.value = normalizeWorkbenchTeamSlots(
      options.teamSlots,
      nextSelection
    );
  }
  const teamSlotCharacterRemap = createTeamSlotCharacterRemap(
    previousTeamSlots,
    teamSlots.value
  );
  remapInitialControlledActor(teamSlotCharacterRemap);
  actorConfigs.value = normalizeWorkbenchActorConfigs(
    actorConfigs.value,
    nextSelection,
    teamSlots.value
  );
  applyWorkbenchConfigurationState(
    reconcileWorkbenchConfigurationState({
      configurationLibrary: configurationLibrary.value,
      configurationSelection: configurationSelection.value,
      selection: nextSelection,
      actorConfigs: actorConfigs.value,
      enemyConfig: enemyConfig.value,
      syncSelectedValues: false,
    })
  );

  normalizeActionLibraryCharacterId(teamSlots.value, teamSlotCharacterRemap);

  if (teamSlotCharacterRemap.size > 0) {
    const nextActionDrafts = actionDrafts.value.map(action => {
      const nextAction = { ...action };
      const nextActorCharacterId = teamSlotCharacterRemap.get(
        Number(action.actorCharacterId)
      );
      if (nextActorCharacterId != null) {
        nextAction.actorCharacterId = nextActorCharacterId;
      }
      if (nextAction.type === ACTION_TYPES.SWITCH) {
        const nextTargetCharacterId = teamSlotCharacterRemap.get(
          Number(action.targetCharacterId)
        );
        if (nextTargetCharacterId != null) {
          nextAction.targetCharacterId = nextTargetCharacterId;
        }
      }
      return nextAction;
    });
    actionDrafts.value = normalizeWorkbenchActionDrafts(
      nextActionDrafts,
      nextSelection,
      teamSlots.value
    );
  }

  if (characterChanged) {
    selectedActionId.value = actionDrafts.value[0]?.id ?? '';
  }

  markDraftDirty();
}

function updateInitialControlledActor(characterId) {
  const actor = scenario.value.actors.find(
    item => Number(item.characterId) === Number(characterId)
  );
  if (
    !actor ||
    actor.id === initialRuntimeState.value?.controlledActor?.actorId
  ) {
    return;
  }
  recordWorkbenchHistorySnapshot();
  initialRuntimeState.value = normalizeInitialRuntimeState({
    ...(initialRuntimeState.value ?? {}),
    controlledActor: {
      actorId: actor.id,
      characterId: actor.characterId,
      actorName: actor.name,
    },
  });
  actionLibraryCharacterId.value = Number(actor.characterId);
  markDraftDirty();
}

function remapInitialControlledActor(characterRemap) {
  const controlledActor = initialRuntimeState.value?.controlledActor;
  const nextCharacterId = characterRemap.get(
    Number(controlledActor?.characterId)
  );
  if (nextCharacterId == null) return;
  const character = workbenchSeed.gameData.characters.find(
    item => Number(item.id) === Number(nextCharacterId)
  );
  initialRuntimeState.value = normalizeInitialRuntimeState({
    ...initialRuntimeState.value,
    controlledActor: {
      actorId: `actor-${nextCharacterId}`,
      characterId: nextCharacterId,
      actorName: character?.name ?? null,
    },
  });
}

function updateAction(patch) {
  const selectedActionValue = effectiveScenarioActionById.value.get(
    String(selectedActionId.value)
  );
  const derivedParentActionId =
    selectedActionValue?.derivedAction?.readOnly === true
      ? selectedActionValue.parentActionId
      : null;
  if (
    derivedParentActionId &&
    Object.keys(patch).some(key => key !== 'hitOverrides')
  ) {
    return false;
  }
  const actionId = derivedParentActionId ?? selectedActionId.value;
  if (
    Object.prototype.hasOwnProperty.call(patch, 'startMs') &&
    Object.keys(patch).length === 1 &&
    expandSimultaneousActionIds([actionId]).length > 1
  ) {
    return updateActionTime({ actionId, startMs: patch.startMs });
  }
  recordWorkbenchHistorySnapshot();
  const previousAction = findActionDraftById(actionId);
  const editSourceFocus = captureActionEditSourceFocus(actionId);
  actionDrafts.value = actionDrafts.value.map(action => {
    if (action.id !== actionId) {
      return action;
    }

    const normalizedPatch = applyInsertionLifecyclePatch(
      action,
      normalizeActionPatch(action, patch)
    );
    if (action.type !== ACTION_TYPES.SKILL) {
      return createWorkbenchActionDraft({
        ...action,
        ...normalizedPatch,
        startMs: clampNumber(
          normalizedPatch.startMs ?? action.startMs,
          0,
          project.value.time.durationMs
        ),
        durationMs:
          action.type === ACTION_TYPES.SWITCH
            ? 0
            : clampNumber(
                normalizedPatch.durationMs ?? action.durationMs,
                1,
                project.value.time.durationMs
              ),
      });
    }

    const nextActorCharacterId = Number(
      normalizedPatch.actorCharacterId ??
        action.actorCharacterId ??
        selection.value.characterId
    );
    const skill = resolveSkillForActionPatch(
      action,
      normalizedPatch,
      nextActorCharacterId
    );
    const skillChanged = Number(skill.id) !== Number(action.skillId);
    const nextLevel = skillChanged
      ? 1
      : (normalizedPatch.level ?? action.level);
    const nextActionVariantIndex = skillChanged
      ? 0
      : (normalizedPatch.actionVariantIndex ??
        normalizedPatch.damageSegmentIndex ??
        action.actionVariantIndex ??
        action.damageSegmentIndex);

    return createWorkbenchActionDraft({
      ...action,
      ...normalizedPatch,
      skillId: skill.id,
      actorCharacterId: nextActorCharacterId,
      startMs: clampNumber(
        normalizedPatch.startMs ?? action.startMs,
        0,
        project.value.time.durationMs
      ),
      level: clampNumber(nextLevel, 1, skill.level.values.length),
      actionVariantIndex: nextActionVariantIndex,
      damageSegmentIndex: nextActionVariantIndex,
    });
  });
  if (patch.actorCharacterId != null) {
    setActionLibraryCharacterId(patch.actorCharacterId);
  }
  recordActionEditSource(actionId, patch, {
    previousAction,
    nextAction: findActionDraftById(actionId),
    focus: editSourceFocus,
  });
  markDraftDirty();
}

function updateEnemyConfig(patch) {
  recordWorkbenchHistorySnapshot();
  const nextEnemyConfig = normalizeWorkbenchEnemyConfig({
    ...enemyConfig.value,
    ...patch,
  });
  applyWorkbenchConfigurationState(
    updateSelectedWorkbenchConfigurationInstance(
      {
        configurationLibrary: configurationLibrary.value,
        configurationSelection: configurationSelection.value,
        selection: selection.value,
        actorConfigs: actorConfigs.value,
        enemyConfig: enemyConfig.value,
      },
      {
        kind: 'enemy',
        enemyId: selection.value.enemyId,
        config: nextEnemyConfig,
      }
    )
  );
  markDraftDirty();
}

function updateActorConfig(patch = {}) {
  const { characterId, loadout = {} } = patch;
  const activeConfig = actorConfigs.value.find(
    config => Number(config.characterId) === Number(characterId)
  );
  if (!activeConfig) {
    return;
  }
  recordWorkbenchHistorySnapshot();
  const hasInitialSp = Object.prototype.hasOwnProperty.call(patch, 'initialSp');
  const hasLevel = Object.prototype.hasOwnProperty.call(patch, 'level');
  const nextActorConfigs = normalizeWorkbenchActorConfigs(
    actorConfigs.value.map(config => {
      if (Number(config.characterId) !== Number(characterId)) {
        return config;
      }
      return {
        ...config,
        ...(hasInitialSp ? { initialSp: patch.initialSp } : {}),
        ...(hasLevel ? { level: patch.level } : {}),
        cultivation: {
          ...config.cultivation,
          ...patch.cultivation,
        },
        loadout: {
          ...config.loadout,
          ...loadout,
          equipment: {
            ...config.loadout?.equipment,
            ...loadout.equipment,
          },
          equipmentLevels: {
            ...config.loadout?.equipmentLevels,
            ...loadout.equipmentLevels,
          },
          kiboConfig: {
            ...config.loadout?.kiboConfig,
            ...loadout.kiboConfig,
            comprehensionByAttribute: {
              ...config.loadout?.kiboConfig?.comprehensionByAttribute,
              ...loadout.kiboConfig?.comprehensionByAttribute,
            },
          },
        },
      };
    }),
    selection.value,
    teamSlots.value
  );
  applyWorkbenchConfigurationState(
    updateSelectedWorkbenchConfigurationInstance(
      {
        configurationLibrary: configurationLibrary.value,
        configurationSelection: configurationSelection.value,
        selection: selection.value,
        actorConfigs: actorConfigs.value,
        enemyConfig: enemyConfig.value,
      },
      {
        kind: 'actor',
        characterId: Number(characterId),
        config: nextActorConfigs.find(
          config => Number(config.characterId) === Number(characterId)
        ),
      }
    )
  );
  markDraftDirty();
}

function updateTimelineInitialEnergy(request = {}) {
  if (request.ownerKind === 'actor') {
    const actor = scenario.value.actors.find(
      item =>
        item.id === request.actorId ||
        Number(item.characterId) === Number(request.characterId)
    );
    if (!actor) return false;
    const curve =
      simulationResult.value.runtimeOutputs.stateCurves.resources.curvesByActor?.find(
        item => item.actorId === actor.id
      );
    const maxValue = resolveInitialEnergyMax(
      curve?.stateMetric?.maxValue,
      request.maxValue
    );
    const currentValue = normalizeInitialEnergyInput(
      request.currentValue,
      maxValue
    );
    const activeConfig = actorConfigs.value.find(
      config => Number(config.characterId) === Number(actor.characterId)
    );
    if (
      currentValue == null ||
      Number(activeConfig?.initialSp ?? 0) === currentValue
    ) {
      return false;
    }
    updateActorConfig({
      characterId: actor.characterId,
      initialSp: currentValue,
    });
    return true;
  }
  if (request.ownerKind === 'special-resource') {
    return updateInitialSpecialResource(request);
  }
  if (request.ownerKind !== 'kibo') return false;
  return updateInitialKiboEnergy(request);
}

function updateInitialSpecialResource(request = {}) {
  const actorId = String(request.actorId ?? '').trim();
  const resourceIdentity = String(request.resourceIdentity ?? '').trim();
  if (!actorId || !resourceIdentity) return false;
  const runtimeCurve =
    simulationResult.value.runtimeOutputs.stateCurves.resources.curvesBySpecialResource?.find(
      curve =>
        curve.actorId === actorId && curve.resourceIdentity === resourceIdentity
    );
  if (
    !runtimeCurve ||
    runtimeCurve.scenarioConfigurable !== true ||
    !Number.isFinite(Number(runtimeCurve.maxValue))
  ) {
    return false;
  }
  const maxValue = Number(runtimeCurve.maxValue);
  const inputStep = normalizeInitialResourceStep(
    runtimeCurve.inputStep ?? request.inputStep
  );
  const currentValue = normalizeInitialSpecialResourceInput(
    request.currentValue,
    maxValue,
    inputStep
  );
  if (currentValue == null) return false;
  const currentRows = initialRuntimeState.value?.specialResourcesByActor ?? [];
  const currentRow = currentRows.find(
    row => row.actorId === actorId && row.resourceIdentity === resourceIdentity
  );
  if (
    Number(currentRow?.currentValue ?? runtimeCurve.initialValue ?? 0) ===
      currentValue &&
    Number(currentRow?.maxValue ?? maxValue) === maxValue
  ) {
    return false;
  }
  const actor = scenario.value.actors.find(item => item.id === actorId);
  recordWorkbenchHistorySnapshot();
  initialRuntimeState.value = normalizeInitialRuntimeState({
    ...(initialRuntimeState.value ?? {}),
    specialResourcesByActor: [
      ...currentRows.filter(
        row =>
          row.actorId !== actorId || row.resourceIdentity !== resourceIdentity
      ),
      {
        ...(currentRow ?? {}),
        actorId,
        characterId:
          actor?.characterId ?? runtimeCurve.characterId ?? request.characterId,
        actorName: actor?.name ?? runtimeCurve.actorName ?? null,
        resourceIdentity,
        resourceName: runtimeCurve.resourceName ?? request.resourceName ?? null,
        currentValue,
        maxValue,
        inputStep,
        scenarioConfigurable: true,
        baselineStatus: 'scenario-configurable-initial-state',
      },
    ],
  });
  markDraftDirty();
  return true;
}

function updateInitialKiboEnergy(request = {}) {
  const slotId = String(request.slotId ?? '').trim();
  const kiboId = Number(request.kiboId);
  if (!slotId || !Number.isInteger(kiboId) || kiboId <= 0) return false;
  const runtimeCurve =
    simulationResult.value.runtimeOutputs.stateCurves.resources.curvesByKibo?.find(
      curve =>
        curve.slotId === slotId && Number(curve.kiboId) === Number(kiboId)
    );
  if (!runtimeCurve) return false;
  const topologyGroup =
    project.value.metadata.timelineTopology.actorGroups.find(
      group => group.kiboEnergyCurve?.slotId === slotId
    );
  const configuredKiboId = Number(
    topologyGroup?.kiboLane?.kiboId ?? topologyGroup?.kiboEnergyCurve?.kiboId
  );
  if (configuredKiboId !== kiboId) return false;
  const actor = scenario.value.actors.find(
    item => item.id === (runtimeCurve.actorId ?? topologyGroup?.actorId)
  );
  const maxValue = resolveInitialEnergyMax(
    runtimeCurve.stateMetric?.maxValue,
    request.maxValue
  );
  const currentValue = normalizeInitialEnergyInput(
    request.currentValue,
    maxValue
  );
  if (currentValue == null) return false;
  const currentRows = initialRuntimeState.value?.kiboEnergyBySlot ?? [];
  const currentRow = currentRows.find(
    row => row.slotId === slotId && Number(row.kiboId) === kiboId
  );
  if (
    Number(currentRow?.currentValue ?? 0) === currentValue &&
    Number(currentRow?.maxValue ?? maxValue) === maxValue
  ) {
    return false;
  }
  const kibo = loadoutOptions.kibos.find(item => Number(item.id) === kiboId);
  recordWorkbenchHistorySnapshot();
  initialRuntimeState.value = normalizeInitialRuntimeState({
    ...(initialRuntimeState.value ?? {}),
    kiboEnergyBySlot: [
      ...currentRows.filter(row => row.slotId !== slotId),
      {
        slotId,
        actorId: actor?.id ?? runtimeCurve.actorId ?? null,
        characterId: actor?.characterId ?? request.characterId ?? null,
        kiboId,
        kiboName: kibo?.name ?? request.kiboName ?? null,
        currentValue,
        maxValue,
      },
    ],
  });
  markDraftDirty();
  return true;
}

function resolveInitialEnergyMax(runtimeMaxValue, projectedMaxValue) {
  const runtimeMax = Number(runtimeMaxValue);
  if (Number.isFinite(runtimeMax) && runtimeMax > 0) return runtimeMax;
  const projectedMax = Number(projectedMaxValue);
  return Number.isFinite(projectedMax) && projectedMax > 0
    ? projectedMax
    : null;
}

function normalizeInitialEnergyInput(value, maxValue) {
  const number = Number(value);
  if (!Number.isFinite(number) || !Number.isFinite(maxValue)) return null;
  return (
    Math.round((clampNumber(number, 0, maxValue) + Number.EPSILON) * 100) / 100
  );
}

function normalizeInitialResourceStep(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 1;
}

function normalizeInitialSpecialResourceInput(value, maxValue, inputStep) {
  const number = Number(value);
  if (!Number.isFinite(number) || !Number.isFinite(maxValue) || maxValue <= 0) {
    return null;
  }
  const clampedValue = clampNumber(number, 0, maxValue);
  const ratio = clampedValue / inputStep;
  if (Math.abs(ratio - Math.round(ratio)) >= 1e-8) return null;
  return Math.round(ratio) * inputStep;
}

function applyWorkbenchConfigurationCommand(command = {}) {
  const result = applyWorkbenchConfigurationInstanceCommand(
    {
      configurationLibrary: configurationLibrary.value,
      configurationSelection: configurationSelection.value,
      selection: selection.value,
      actorConfigs: actorConfigs.value,
      enemyConfig: enemyConfig.value,
    },
    command
  );
  if (!result.changed) {
    return false;
  }
  recordWorkbenchHistorySnapshot();
  applyWorkbenchConfigurationState(result);
  markDraftDirty();
  return true;
}

function updateActionTime({ actionId, startMs }) {
  const previousAction = findActionDraftById(actionId);
  if (!previousAction) {
    return false;
  }
  const simultaneousActionIds = expandSimultaneousActionIds([actionId]);
  if (isConstraintAssistedPlacement() || simultaneousActionIds.length > 1) {
    return moveSelectedActions({
      actionIds: simultaneousActionIds,
      primaryActionId: actionId,
      offsetMs: Number(startMs) - Number(previousAction.startMs),
    });
  }
  const editSourceFocus = captureActionEditSourceFocus(actionId);
  selectedActionId.value = actionId;
  const nextActions = actionDrafts.value.map(action => {
    if (action.id !== actionId) {
      return action;
    }

    return createWorkbenchActionDraft({
      ...action,
      ...clearInsertionForManualEdit(action),
      startMs: clampNumber(startMs, 0, project.value.time.durationMs),
    });
  });
  lastActionPlacementProposal.value = createActionPlacementProposal({
    requestedActions: nextActions.filter(action => action.id === actionId),
    requestedLaneId: resolveDraftLaneId(
      nextActions.find(action => action.id === actionId)
    ),
  });
  recordWorkbenchHistorySnapshot();
  actionDrafts.value = nextActions;
  recordActionEditSource(
    actionId,
    { startMs },
    {
      previousAction,
      nextAction: findActionDraftById(actionId),
      focus: editSourceFocus,
    }
  );
  markDraftDirty();
  return true;
}

function updateActionDuration({ actionId, durationMs }) {
  const previousAction = findActionDraftById(actionId);
  if (!previousAction || previousAction.type === ACTION_TYPES.SWITCH) {
    return false;
  }
  recordWorkbenchHistorySnapshot();
  const editSourceFocus = captureActionEditSourceFocus(actionId);
  selectedActionId.value = actionId;
  actionDrafts.value = actionDrafts.value.map(action => {
    if (action.id !== actionId) {
      return action;
    }

    return createWorkbenchActionDraft({
      ...action,
      ...clearInsertionForManualEdit(action),
      durationMs: clampNumber(
        durationMs,
        1,
        Math.max(1, project.value.time.durationMs - action.startMs)
      ),
    });
  });
  recordActionEditSource(
    actionId,
    { durationMs },
    {
      previousAction,
      nextAction: findActionDraftById(actionId),
      focus: editSourceFocus,
    }
  );
  markDraftDirty();
}

function rebindTimelineActionDraftToCharacter(action, targetCharacterId) {
  if (
    !Number.isInteger(targetCharacterId) ||
    Number(action.actorCharacterId) === targetCharacterId
  ) {
    return action;
  }

  const patch = { actorCharacterId: targetCharacterId };
  if (action.type === ACTION_TYPES.SKILL) {
    const currentSkill = findSkillById(action.skillId);
    if (Number(currentSkill?.characterId) !== targetCharacterId) {
      const nextSkill = findFirstSkillForCharacter(targetCharacterId);
      if (nextSkill) {
        patch.skillId = nextSkill.id;
        patch.level = 1;
        patch.actionVariantIndex = 0;
        patch.damageSegmentIndex = 0;
      }
    }
  }

  if (
    action.type === ACTION_TYPES.SWITCH &&
    Number(action.targetCharacterId) === targetCharacterId
  ) {
    patch.targetCharacterId =
      resolveAlternateActorCharacterId(targetCharacterId);
  }

  return createWorkbenchActionDraft({
    ...action,
    ...patch,
    ...clearInsertionForManualEdit(action),
  });
}

async function addSkillAction(actionEntryOrSkillId, insertOptions = {}) {
  if (!(await ensureVerifiedCombatMechanicsForInsertion())) {
    draftStatus.value = '战斗机制数据加载失败，暂时无法加入动作';
    return false;
  }
  const actorCharacterId = Number(
    insertOptions.actorCharacterId ??
      actionLibraryActor.value?.characterId ??
      selectedDraft.value.actorCharacterId
  );
  let actionEntry = normalizeActionEntryInput(
    actionEntryOrSkillId,
    actorCharacterId
  );
  const sourceActionEntry = actionEntry;
  if (!isActionEntrySchedulable(actionEntry)) {
    draftStatus.value = formatUnschedulableActionMessage(actionEntry);
    return false;
  }
  const scheduling = resolveWorkbenchActionScheduling(actionEntry);
  const skill = resolveContextSkill(actorCharacterId, actionEntry.skillId);
  const level = resolveSkillInsertLevel(actorCharacterId, skill);
  const fallbackStartMs =
    insertOptions.requestedStartMs ??
    resolveInsertStartMs(resolveInsertIndex());
  const requestedStartMs = resolveVerifiedAssistedInsertStartMs({
    entry: actionEntry,
    actorCharacterId,
    fallbackStartMs,
    allowNormalAttackWindowSnap: insertOptions.requestedStartMs == null,
  });
  const actionEntryResolution = resolveVerifiedStateSelectedActionEntry({
    entry: actionEntry,
    actorCharacterId,
    timeMs: requestedStartMs,
  });
  if (actionEntryResolution.status === 'blocked') {
    draftStatus.value = formatVerifiedNormalAttackInputBlockedMessage(
      actionEntryResolution
    );
    return false;
  }
  actionEntry = actionEntryResolution.entry;
  if (actionEntry.kind === 'star-combo') {
    return insertTimelineEntry({
      entry: createWorkbenchTimelineEntry({
        ...actionEntry,
        type: ACTION_TYPES.SKILL,
      }),
      laneId: resolveDraftLaneId({
        type: ACTION_TYPES.SKILL,
        actorCharacterId,
      }),
      startMs: requestedStartMs,
    });
  }
  const nextActionId = createNextActionId();
  const createAttackInputDraftsAt = createAttackInputDraftFactory({
    entry: sourceActionEntry,
    actorCharacterId,
    level,
    firstActionId: nextActionId,
  });
  const attackInputResolution = createAttackInputDraftsAt(requestedStartMs);
  if (attackInputResolution.status === 'blocked') {
    draftStatus.value = formatVerifiedNormalAttackInputBlockedMessage(
      attackInputResolution
    );
    return false;
  }
  const attackInputDrafts = attackInputResolution.drafts;
  if (attackInputDrafts.length) {
    addInsertedActionGroup(attackInputDrafts, {
      resolveAtStartMs: startMs => {
        const resolved = createAttackInputDraftsAt(startMs);
        if (resolved.status === 'blocked') {
          draftStatus.value =
            formatVerifiedNormalAttackInputBlockedMessage(resolved);
        }
        return resolved.drafts;
      },
    });
    return;
  }
  addInsertedAction(
    {
      id: nextActionId,
      skillId: skill.id,
      actorCharacterId,
      level,
      actionVariantIndex: actionEntry.actionVariantIndex ?? 0,
      damageSegmentIndex: actionEntry.actionVariantIndex ?? 0,
      durationMs: scheduling.durationMs,
      ...createActionTimingDraftFields(
        actionEntry,
        scheduling,
        actorCharacterId
      ),
      note:
        actionEntry.note ??
        `${actionEntry.label ?? '动作'}：${actionEntry.rawValue ?? '倍率待补'}；真实动作帧等待 asset 或运行时捕获补充。`,
    },
    { requestedStartMs }
  );
}

function addDefaultSkillAction() {
  const actorCharacterId = Number(
    actionLibraryActor.value?.characterId ??
      selectedDraft.value.actorCharacterId
  );
  const entry = getSkillActionCatalog(
    getSkillsForCharacter(actorCharacterId),
    1
  )[0];
  if (entry) {
    addSkillAction(entry, { actorCharacterId });
  }
}

function createAttackInputDraftFactory({
  entry,
  actorCharacterId,
  level,
  firstActionId,
} = {}) {
  const createdAt = new Date().toISOString();
  return startMs => {
    const resolution = resolveVerifiedStateSelectedActionEntry({
      entry,
      actorCharacterId,
      timeMs: startMs,
    });
    const selectedEntry = resolution.entry;
    if (resolution.status === 'blocked') {
      return { ...resolution, drafts: [] };
    }
    if (!selectedEntry?.attackInputSegments?.length) {
      return { ...resolution, drafts: [] };
    }
    const usedActionIds = new Set(actionDrafts.value.map(action => action.id));
    usedActionIds.add(firstActionId);
    const drafts = createWorkbenchAttackInputChainDrafts({
      entry: selectedEntry,
      actorCharacterId,
      skillId: selectedEntry.skillId,
      level,
      startMs,
      createActionId: (_, index) => {
        if (index === 0) return firstActionId;
        if (String(firstActionId).includes('preview')) {
          return `${firstActionId}-a${String(index + 1).padStart(2, '0')}`;
        }
        return createNextActionIdFromUsedIds(usedActionIds);
      },
      createdAt,
    });
    return drafts.length
      ? { ...resolution, drafts }
      : {
          status: 'blocked',
          reason: 'verified-normal-attack-input-materialization-failed',
          reasons: ['verified-normal-attack-input-produced-no-draft'],
          entry: null,
          chain: resolution.chain ?? null,
          drafts: [],
        };
  };
}

function resolveVerifiedStateSelectedActionEntry({
  entry,
  actorCharacterId,
  timeMs,
} = {}) {
  const graph = getVerifiedActionVariantGraph();
  const actorId = resolveScenarioActorId(actorCharacterId);
  const variantRuntime =
    simulationResult.value.verifiedActionVariantRuntime ?? null;
  return resolveVerifiedNormalAttackInputEntry({
    entry,
    graph,
    ownerId: actorCharacterId,
    actorId,
    timeMs,
    effectIntervals: effectIntervalProjection.value.intervals,
    variantRuntime,
    actions: actionDrafts.value,
    runtimeSelections: variantRuntime?.selections ?? [],
  });
}

function formatVerifiedNormalAttackInputBlockedMessage(resolution) {
  const reason = String(resolution?.reason ?? '').trim();
  if (reason === 'verified-normal-attack-input-resource-unavailable') {
    return '当前资源不足，续段窗内的普攻输入未加入';
  }
  if (reason === 'verified-normal-attack-input-active-window-unresolved') {
    return '当前续段窗的目标不唯一或未验证，普攻 A1 未加入';
  }
  return '当前普攻输入没有唯一可执行形态，未加入动作';
}

function resolveVerifiedAssistedInsertStartMs({
  entry,
  actorCharacterId,
  fallbackStartMs,
  allowNormalAttackWindowSnap = false,
} = {}) {
  if (!isConstraintAssistedPlacement()) {
    return fallbackStartMs;
  }
  if (allowNormalAttackWindowSnap && entry?.attackInputSegments?.length) {
    const fallbackResolution = resolveVerifiedStateSelectedActionEntry({
      entry,
      actorCharacterId,
      timeMs: fallbackStartMs,
    });
    const sourceAction = actionDrafts.value.find(
      action =>
        String(action.id) ===
        String(fallbackResolution.phase?.sourceActionId ?? '')
    );
    const phaseWindow = fallbackResolution.phase?.window;
    const candidateStartMs = Number.isFinite(Number(phaseWindow?.startMs))
      ? Number(phaseWindow.startMs)
      : sourceAction && Number.isInteger(Number(phaseWindow?.startFrame))
        ? snapMsToFrame(
            Number(sourceAction.startMs) +
              frameToMs(Number(phaseWindow.startFrame))
          )
        : null;
    if (
      fallbackResolution.status === 'blocked' &&
      fallbackResolution.phase?.expected &&
      candidateStartMs != null &&
      candidateStartMs >= 0 &&
      candidateStartMs <= project.value.time.durationMs &&
      resolveVerifiedStateSelectedActionEntry({
        entry,
        actorCharacterId,
        timeMs: candidateStartMs,
      }).status === 'selected'
    ) {
      return candidateStartMs;
    }
  }
  const mapping = getVerifiedCombatActionMapping({
    type: ACTION_TYPES.SKILL,
    skillId: entry?.skillId,
    actionVariantIndex:
      entry?.actionVariantIndex ?? entry?.damageSegmentIndex ?? 0,
    actor: { characterId: actorCharacterId },
  });
  const context = resolveVerifiedContextActionStartMs({
    actions: actionDrafts.value,
    selections:
      simulationResult.value.verifiedActionVariantRuntime?.selections ?? [],
    graph: getVerifiedActionVariantGraph(),
    ownerId: actorCharacterId,
    actorId: resolveScenarioActorId(actorCharacterId),
    targetControlSkillId: mapping?.controlSkillId,
    effectIntervals: effectIntervalProjection.value.intervals,
    timelineDurationMs: project.value.time.durationMs,
  });
  return context?.startMs ?? fallbackStartMs;
}

function resolveScenarioActorId(actorCharacterId) {
  return (
    scenario.value.actors.find(
      actor => Number(actor.characterId) === Number(actorCharacterId)
    )?.id ?? null
  );
}

function setActionPlacementMode(mode) {
  const nextMode = Object.values(WORKBENCH_ACTION_PLACEMENT_MODES).includes(
    mode
  )
    ? mode
    : WORKBENCH_ACTION_PLACEMENT_MODES.FREE;
  if (actionPlacementMode.value === nextMode) {
    return;
  }
  actionPlacementMode.value = nextMode;
  lastActionPlacementProposal.value = null;
  clearActionPlacementPreview();
}

function isConstraintAssistedPlacement() {
  return (
    !isCnPlanning.value &&
    actionPlacementMode.value === WORKBENCH_ACTION_PLACEMENT_MODES.ASSISTED
  );
}

function applyConstraintAssistedProposal(proposal, requestedActions) {
  if (!isConstraintAssistedPlacement()) {
    return requestedActions;
  }
  if (!proposal?.committable) {
    draftStatus.value =
      '约束辅助：' + (proposal?.conflicts?.[0]?.message ?? '当前位置无法提交');
    return null;
  }
  const proposedById = new Map(
    (proposal.proposedActions ?? []).map(action => [action.id, action])
  );
  return requestedActions.map(action => ({
    ...action,
    ...(proposedById.get(action.id) ?? {}),
  }));
}

function resolveCommittedInsertPlacement(placement) {
  if (!isConstraintAssistedPlacement()) {
    return placement;
  }
  const proposedActions = applyConstraintAssistedProposal(
    placement?.proposal,
    placement?.proposal?.proposedActions ?? []
  );
  const proposedAction = proposedActions?.[0];
  if (!proposedAction) {
    return null;
  }
  const adjustment = placement.proposal.adjustments?.[0];
  return {
    ...placement,
    assisted: true,
    autoDelayed: proposedAction.startMs > placement.requestedStartMs,
    conflictActionIds: [
      ...new Set(
        (placement.proposal.adjustments ?? [])
          .flatMap(issue => [
            issue?.actionId,
            issue?.blockingActionId,
            ...(issue?.actionIds ?? []),
          ])
          .filter(
            actionId =>
              actionId && actionId !== placement.proposal.requestedActionIds[0]
          )
      ),
    ],
    startMs: proposedAction.startMs,
    reason: adjustment?.code ?? 'constraint-assisted',
  };
}

function replacePlacementActions(actions, proposedActions) {
  const proposedById = new Map(
    (proposedActions ?? []).map(action => [action.id, action])
  );
  return actions.map(action =>
    proposedById.has(action.id)
      ? createWorkbenchActionDraft({
          ...action,
          ...proposedById.get(action.id),
          ...clearInsertionForManualEdit(action),
        })
      : action
  );
}

function createPlacementPreflightIssue(code, message) {
  return {
    schemaVersion: 1,
    code,
    status: WORKBENCH_ACTION_PLACEMENT_STATUSES.BLOCKED,
    message,
    source: {
      sourceKind: 'workbench-timeline-lane-contract',
    },
  };
}

function previewActionPlacement(payload = {}) {
  if(isCnPlanning.value)return previewCnPlanningMove(payload);
  if (payload.kind === 'move') {
    const request = createMoveActionPlacementRequest(payload);
    if (!request) {
      clearActionPlacementPreview();
      return;
    }
    lastActionPlacementProposal.value = request.proposal;
    actionPlacementPreview.value = createActionPlacementPreviewState({
      kind: 'move',
      proposal: request.proposal,
      requestedActions: request.requestedActions,
    });
    return;
  }
  if (payload.kind === 'insert') {
    previewTimelineEntryPlacement(payload);
    return;
  }
  if (payload.kind === 'fragment') {
    previewTimelineFragmentPlacement(payload);
  }
}

function createActionPlacementPreviewState({
  kind,
  proposal,
  requestedActions,
  label = '',
  icon = null,
} = {}) {
  return {
    active: true,
    kind,
    label,
    icon,
    proposal,
    requestedActions: decorateActionPlacementPreviewActions(
      requestedActions,
      label,
      icon
    ),
    proposedActions: decorateActionPlacementPreviewActions(
      proposal?.proposedActions,
      label,
      icon
    ),
  };
}

function decorateActionPlacementPreviewActions(
  actions = [],
  fallbackLabel = '',
  fallbackIcon = null
) {
  const scenarioActionById = new Map(
    (scenario.value.actions ?? []).map(action => [action.id, action])
  );
  return (actions ?? []).map(action => {
    const scenarioAction = scenarioActionById.get(action.id);
    return {
      ...action,
      laneId: resolveDraftLaneId(action),
      label:
        scenarioAction?.name ?? action.name ?? (fallbackLabel || action.id),
      icon: scenarioAction?.icon ?? action.icon ?? fallbackIcon,
      timelineSlot: scenarioAction?.timelineSlot ?? 0,
    };
  });
}

function clearActionPlacementPreview() {
  actionPlacementPreview.value = null;
  clearCnPlanningMovePreview();
}

function addWaitAction() {
  addInsertedAction({
    id: createNextActionId(),
    type: ACTION_TYPES.WAIT,
    skillId: selectedDraft.value.skillId,
    actorCharacterId: actionLibraryCharacterId.value,
    durationMs: 1000,
    level: selectedDraft.value.level,
    note: '等待窗口',
  });
}

function cnSwitchSourceAt(startMs) {
  const report = cnTimelineReportKey.value === cnTimelineInputKey.value ? cnTimelineReport.value : null;
  const foreground = report?.teamSwitches?.foregroundWindows.find(row => row.startMs <= startMs && startMs < row.endMs);
  return foreground?.characterId ?? cnPlanningSwitchPlan.value.initialCharacterId;
}

function resolveCnSwitchAppendTarget(options = {}) {
  const provisionalMs = options.startMs ?? suggestCnPlanningAppendStart({
    actions: actionDrafts.value,
    projectedActions: cnPlanningActions.value,
  });
  const foreground = cnSwitchSourceAt(provisionalMs);
  const target = options.targetCharacterId ?? (
    cnPlanningActiveHero.value?.characterId !== foreground
      ? cnPlanningActiveHero.value?.characterId
      : cnPlanningActors.value.find(actor => actor.characterId !== foreground)?.characterId
  );
  return { provisionalMs, foreground, target };
}

function resolveCnSwitchAppendQuery(options = {}) {
  const { foreground, target } = resolveCnSwitchAppendTarget(options);
  if (!foreground || !target) return null;
  return buildCnHandoffQuery({
    actions: actionDrafts.value,
    type: 'switch',
    actorCharacterId: foreground,
    targetCharacterId: target,
  });
}

function requestCnPlanningSwitch(options = {}) {
  if (!isCnPlanning.value || options.startMs != null || !actionDrafts.value.length) {
    return addSwitchAction(options);
  }
  if (cnPlanningActors.value.length < 2) return false;
  if (cnStaticFirstPlanning.value) {
    if (cnNormalChainRunning.value || cnHandoffVerifyRunning.value || cnAppendQueue.value.length) {
      cnAppendQueue.value = [
        ...cnAppendQueue.value,
        {
          kind: 'switch',
          options: { targetCharacterId: options.targetCharacterId },
          characterId: cnPlanningActiveHero.value?.characterId,
          scenarioId: scenarioWorkspace.value.activeScenarioId,
        },
      ];
      return true;
    }
    return addSwitchAction(options);
  }
  const query = resolveCnSwitchAppendQuery(options);
  const settledGuide = query ? resolveCnPreferredHandoffGuide(query) : null;
  const resolvedByStatic = settledGuide?.source === 'static-catalog' || settledGuide?.skipVerification === true;
  if (
    cnNormalChainRunning.value ||
    cnHandoffVerifyRunning.value ||
    cnAppendQueue.value.length ||
    (!resolvedByStatic && typeof Worker === 'function' && cnPlanningCalculationSupport.value.supported &&
      (cnTimelineReportKey.value !== cnTimelineInputKey.value || (query && !isCnHandoffGuideSettled(settledGuide))))
  ) {
    cnAppendQueue.value = [
      ...cnAppendQueue.value,
      {
        kind: 'switch',
        options: { targetCharacterId: options.targetCharacterId },
        characterId: cnPlanningActiveHero.value?.characterId,
        scenarioId: scenarioWorkspace.value.activeScenarioId,
      },
    ];
    return true;
  }
  return addSwitchAction(options);
}

function addSwitchAction(options={}) {
  if(isCnPlanning.value){
    if(cnPlanningActors.value.length<2){
      const reason='队伍至少需要 2 名角色才能添加切人。';
      draftStatus.value=reason;
      showCnPlanningActionNotice(reason);
      return false;
    }
    const { provisionalMs, foreground, target } = resolveCnSwitchAppendTarget(options);
    if(!target){
      const reason='当前没有可切换的目标角色。';
      draftStatus.value=reason;
      showCnPlanningActionNotice(reason);
      return false;
    }
    let startMs = options.startMs;
    let suggestion = null;
    if(startMs==null){
      const currentReport = cnTimelineReportKey.value === cnTimelineInputKey.value ? cnTimelineReport.value : null;
      const handoffGuides = cnActiveHandoffGuides.value;
      const activePrefixKey = cnActiveHandoffPrefixKey.value;
      const handoffQuery = buildCnHandoffQuery({
        actions: actionDrafts.value,
        type: 'switch',
        actorCharacterId: foreground,
        targetCharacterId: target,
      });
      suggestion = resolveCnPlanningSwitchSuggestion({
        actions: actionDrafts.value,
        projectedActions: cnPlanningActions.value,
        actorId: `actor-${foreground}`,
        targetCharacterId: target,
        sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
        report: currentReport,
        baseline: cnPlanningExecutionBaseline.value,
        baselinesByCharacter: cnPlanningBaselinesByCharacter.value,
        observationMs: timelineDurationMs.value,
        staticHandoffCatalog: isPublicCnPlanning.value,
        handoffGuides,
        prefixKey: activePrefixKey || undefined,
        handoffQuery,
      });
      startMs = suggestion.startMs;
      if(startMs==null){
        const reason = suggestion.status === 'blocked'
          ? formatCnHandoffBlockedReason(suggestion.reasons)
          : '目标角色在当前观察窗内尚未完成离场，请调整动作或切人时点。';
        draftStatus.value = reason;
        showCnPlanningActionNotice(reason);
        return false;
      }
      if(suggestion.source==='fallback'&&provisionalMs!=null){
        const legacyChecked=suggestCnPlanningSwitchStart({
          actions: actionDrafts.value,
          projectedActions: cnPlanningActions.value,
          targetCharacterId: target,
          startMs: provisionalMs,
          sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
          report: currentReport,
        });
        if(legacyChecked==null){
          const reason='目标角色在当前观察窗内尚未完成离场，请调整动作或切人时点。';
          draftStatus.value=reason;
          showCnPlanningActionNotice(reason);
          return false;
        }
        startMs = legacyChecked;
      }
    }
    const alignedSwitchStartMs = alignCnAppendStartMs(startMs, timelineDurationMs.value, CN_PLANNING_INPUT_STEP_MS) ?? 0;
    const action=createCnPlanningSwitchDraft({id:createNextActionId(),catalog:cnPlanningSource.value.catalog,startMs:alignedSwitchStartMs,
      actorCharacterId:foreground,targetCharacterId:target});
    recordWorkbenchHistorySnapshot();actionDrafts.value=[...actionDrafts.value,action];selectedActionId.value=action.id;selectedActionIds.value=[action.id];
    clearCnPlanningActionNotice();
    markDraftDirty({preserveCnAppendQueue:options.queuedAppend===true});
    if(options.handoffFallbackNote)draftStatus.value=options.handoffFallbackNote;
    else if(suggestion?.source==='safe')draftStatus.value=`已按不丢伤最佳衔接切人（${(action.startMs/1000).toFixed(2)}s）`;
    else if(suggestion?.source==='admission')draftStatus.value=`已按切人冷却就绪时刻插入切人（${(action.startMs/1000).toFixed(2)}s）`;
    else if(suggestion?.guide&&suggestion.status==='unknown')draftStatus.value=`切人衔接保伤证据待确认，已按保守时刻插入（${(action.startMs/1000).toFixed(2)}s）`;
    return true;
  }
  const actorCharacterId = Number(
    actionLibraryActor.value?.characterId ??
      selectedDraft.value.actorCharacterId
  );
  addInsertedAction({
    id: createNextActionId(),
    type: ACTION_TYPES.SWITCH,
    skillId: selectedDraft.value.skillId,
    actorCharacterId,
    durationMs: 0,
    level: selectedDraft.value.level,
    targetCharacterId: resolveAlternateActorCharacterId(actorCharacterId),
    note: '切换至副角色',
  });
}

function updateCnTeamSwitchAction(patch){
  const action=actionDrafts.value.find(action=>action.id===patch.id&&action.type==='switch');
  if(!action)return;
  const next=createCnPlanningSwitchDraft({...action,...patch,catalog:cnPlanningSource.value.catalog,
    startMs:snapCnPlanningInputMs(patch.startMs??action.startMs)});
  recordWorkbenchHistorySnapshot();actionDrafts.value=actionDrafts.value.map(action=>action.id===next.id?next:action);markDraftDirty();
}

function addAnnotationAction() {
  addInsertedAction({
    id: createNextActionId(),
    type: ACTION_TYPES.ANNOTATION,
    skillId: selectedDraft.value.skillId,
    actorCharacterId: actionLibraryCharacterId.value,
    durationMs: 600,
    level: selectedDraft.value.level,
    note: '备注',
  });
}

function addResourceAction() {
  const actorCharacterId = Number(
    actionLibraryActor.value?.characterId ??
      selectedDraft.value.actorCharacterId
  );
  addInsertedAction({
    id: createNextActionId(),
    type: ACTION_TYPES.RESOURCE,
    skillId: selectedDraft.value.skillId,
    actorCharacterId,
    durationMs: 600,
    level: selectedDraft.value.level,
    resource: 'sp',
    change: 50,
    reason: 'manual-axis-resource',
    note: '手动资源变化',
  });
}

async function addKiboEventAction(entry = null) {
  if (!isActionEntrySchedulable(entry)) {
    draftStatus.value = formatUnschedulableActionMessage(entry);
    return false;
  }
  if (entry?.eventType === 'break') {
    return insertTimelineEntry({
      entry,
      laneId: resolveDraftLaneId({
        type: ACTION_TYPES.KIBO_EVENT,
        actorCharacterId: actionLibraryCharacterId.value,
      }),
      startMs: resolveInsertStartMs(resolveInsertIndex()),
    });
  }
  const scheduling = resolveWorkbenchActionScheduling(entry);
  addInsertedAction({
    id: createNextActionId(),
    type: ACTION_TYPES.KIBO_EVENT,
    kiboId: entry?.kiboId ?? actionLibraryActor.value?.loadout?.kiboId,
    skillId: entry?.skillId ?? selectedDraft.value.skillId,
    actorCharacterId: actionLibraryCharacterId.value,
    durationMs: scheduling.durationMs,
    level: selectedDraft.value.level,
    eventType: entry?.eventType ?? 'activation',
    name: entry?.label ?? '',
    icon: entry?.icon ?? null,
    ...createActionTimingDraftFields(
      entry,
      scheduling,
      actionLibraryCharacterId.value
    ),
    note: entry?.note ?? '奇波事件标记；效果未接入 calculator。',
  });
}

function addEnemyEventAction() {
  addInsertedAction({
    id: createNextActionId(),
    type: ACTION_TYPES.ENEMY_EVENT,
    skillId: selectedDraft.value.skillId,
    actorCharacterId: actionLibraryCharacterId.value,
    durationMs: 600,
    level: selectedDraft.value.level,
    eventType: 'phase',
    note: '敌人阶段标记',
  });
}

async function insertTimelineEntry({ entry, laneId, startMs }) {
  if(isCnPlanning.value){
    const lane=resolveWorkbenchTimelineLaneTarget(laneId);
    if(!canDropCnPlanningEntry(entry,lane,cnPlanningLibraryActorId.value))return false;
    if(entry.type==='switch')return addSwitchAction({startMs:snapCnPlanningInputMs(startMs),targetCharacterId:lane.characterId});
    if(!['skill','kiboEvent'].includes(entry.type))return false;
    return addCnPlanningAction(entry,{startMs:snapCnPlanningInputMs(startMs)});
  }
  clearActionPlacementPreview();
  const request = await createTimelineEntryInsertionRequest({
    entry,
    laneId,
    startMs,
    actionId: createNextActionId(),
  });
  if (!request) {
    return false;
  }
  if (request.blockedMessage) {
    draftStatus.value = request.blockedMessage;
    return false;
  }
  if (request.targetLane.characterId != null) {
    actionLibraryCharacterId.value = request.actorCharacterId;
  }
  if (request.draftPatches.length > 1 || request.resolveDraftPatchesAtStartMs) {
    const insertion = addInsertedActionGroup(request.draftPatches, {
      actionRelations: request.actionRelations,
      resolveAtStartMs: request.resolveDraftPatchesAtStartMs,
    });
    if (insertion?.committed && request.jointAttackRuntime) {
      combatScenario.value = normalizeCombatScenario({
        ...combatScenario.value,
        jointAttackRuntime: request.jointAttackRuntime,
      });
    }
    return Boolean(insertion?.committed);
  }
  return Boolean(
    addInsertedAction(request.draftPatch, {
      requestedStartMs: request.requestedStartMs,
    })?.committed
  );
}

async function createTimelineEntryInsertionRequest(options = {}) {
  if (!(await ensureVerifiedCombatMechanicsForInsertion())) {
    return {
      blockedMessage: '战斗机制数据加载失败，暂时无法加入动作',
      draftPatches: [],
    };
  }
  const request = createTimelineEntryDraftRequest(options);
  if (!request || request.blockedMessage) {
    return request;
  }
  const actorActionEntries = getSkillActionCatalog(
    getSkillsForCharacter(request.actorCharacterId),
    1
  ).map(entry => normalizeActionEntryInput(entry, request.actorCharacterId));
  const jointAttackInsertion =
    await import('../domain/workbenchJointAttackInsertion');
  if (
    !jointAttackInsertion.isWorkbenchJointAttackTimelineEntry(
      options.entry,
      actorActionEntries
    )
  ) {
    return request;
  }
  try {
    await ensureWorkbenchKiboActionCatalog();
  } catch {
    return { ...request, blockedMessage: '奇波动作目录加载失败，无法加入合击' };
  }

  const usedActionIds = new Set(actionDrafts.value.map(action => action.id));
  usedActionIds.add(options.actionId);
  const companionActionId = String(options.actionId).includes('preview')
    ? `${options.actionId}-joint`
    : createNextActionIdFromUsedIds(usedActionIds);
  const usedRelationIds = new Set(
    actionRelations.value.map(relation => relation.id)
  );
  const relationId = String(options.actionId).includes('preview')
    ? 'relation-placement-preview-joint'
    : createNextWorkbenchActionRelationIdFromUsedIds(usedRelationIds);
  const actorConfig = actorConfigs.value.find(
    config => Number(config.characterId) === Number(request.actorCharacterId)
  );
  const equippedKiboId = Number(actorConfig?.loadout?.kiboId) || null;
  const expansion = jointAttackInsertion.createWorkbenchJointAttackInsertion({
    entry: options.entry,
    actorCharacterId: request.actorCharacterId,
    actorActionEntries,
    kiboActionEntries: (kiboActionsById.value.get(equippedKiboId) ?? []).map(
      entry =>
        normalizeKiboActionEntryInput(
          entry,
          equippedKiboId,
          request.actorCharacterId
        )
    ),
    equippedKiboId,
    baseDraftPatches: request.draftPatches,
    startMs: request.requestedStartMs,
    companionActionId,
    relationId,
    jointAttackRuntime: combatScenario.value?.jointAttackRuntime ?? null,
  });
  return expansion.status === 'blocked'
    ? { ...request, blockedMessage: expansion.message }
    : {
        ...request,
        draftPatch: expansion.draftPatches[0] ?? request.draftPatch,
        draftPatches: expansion.draftPatches,
        actionRelations: expansion.actionRelations ?? [],
        jointAttackRuntime: expansion.jointAttackRuntime ?? null,
      };
}

function createTimelineEntryDraftRequest({
  entry,
  laneId,
  startMs,
  actionId,
} = {}) {
  const targetLane = resolveWorkbenchTimelineLaneTarget(laneId);
  if (
    !targetLane ||
    !isWorkbenchTimelineEntryAllowedInLane(entry, targetLane.kind)
  ) {
    return null;
  }
  const actorCharacterId = Number(
    targetLane.characterId ?? actionLibraryCharacterId.value
  );
  let requestedStartMs = clampNumber(startMs, 0, project.value.time.durationMs);
  let draftPatch;
  let attackInputDrafts = [];
  let resolveDraftPatchesAtStartMs = null;
  if (entry.type === ACTION_TYPES.SKILL) {
    let actionEntry = normalizeActionEntryInput(entry, actorCharacterId);
    const sourceActionEntry = actionEntry;
    if (!isActionEntrySchedulable(actionEntry)) {
      return {
        blockedMessage: formatUnschedulableActionMessage(actionEntry),
        targetLane,
        actorCharacterId,
        requestedStartMs,
        draftPatches: [],
      };
    }
    requestedStartMs = resolveVerifiedAssistedInsertStartMs({
      entry: actionEntry,
      actorCharacterId,
      fallbackStartMs: requestedStartMs,
    });
    const actionEntryResolution = resolveVerifiedStateSelectedActionEntry({
      entry: actionEntry,
      actorCharacterId,
      timeMs: requestedStartMs,
    });
    if (actionEntryResolution.status === 'blocked') {
      return {
        blockedMessage: formatVerifiedNormalAttackInputBlockedMessage(
          actionEntryResolution
        ),
        targetLane,
        actorCharacterId,
        requestedStartMs,
        draftPatches: [],
      };
    }
    actionEntry = actionEntryResolution.entry;
    const skill = resolveContextSkill(actorCharacterId, actionEntry.skillId);
    const level = resolveSkillInsertLevel(actorCharacterId, skill);
    const scheduling = resolveWorkbenchActionScheduling(actionEntry);
    draftPatch = {
      id: actionId,
      skillId: skill.id,
      actorCharacterId,
      level,
      actionVariantIndex: actionEntry.actionVariantIndex ?? 0,
      damageSegmentIndex: actionEntry.actionVariantIndex ?? 0,
      durationMs: scheduling.durationMs,
      ...createActionTimingDraftFields(
        actionEntry,
        scheduling,
        actorCharacterId
      ),
      note:
        actionEntry.note ??
        (actionEntry.label ?? '动作') +
          '：' +
          (actionEntry.rawValue ?? '倍率待补') +
          '；真实动作帧等待 asset 或运行时捕获补充。',
    };
    const createAttackInputDraftsAt = createAttackInputDraftFactory({
      entry: sourceActionEntry,
      actorCharacterId,
      level,
      firstActionId: actionId,
    });
    const attackInputResolution = createAttackInputDraftsAt(requestedStartMs);
    if (attackInputResolution.status === 'blocked') {
      return {
        blockedMessage: formatVerifiedNormalAttackInputBlockedMessage(
          attackInputResolution
        ),
        targetLane,
        actorCharacterId,
        requestedStartMs,
        draftPatches: [],
      };
    }
    attackInputDrafts = attackInputResolution.drafts;
    if (attackInputDrafts.length) {
      resolveDraftPatchesAtStartMs = resolvedStartMs => {
        const resolved = createAttackInputDraftsAt(resolvedStartMs);
        if (resolved.status === 'blocked') {
          draftStatus.value =
            formatVerifiedNormalAttackInputBlockedMessage(resolved);
        }
        return resolved.drafts;
      };
    }
  } else {
    if (
      entry.type === ACTION_TYPES.KIBO_EVENT &&
      !isActionEntrySchedulable(entry)
    ) {
      return {
        blockedMessage: formatUnschedulableActionMessage(entry),
        targetLane,
        actorCharacterId,
        requestedStartMs,
        draftPatches: [],
      };
    }
    const scheduling = resolveWorkbenchActionScheduling(entry);
    draftPatch = {
      id: actionId,
      type: entry.type,
      skillId: entry.skillId ?? selectedDraft.value.skillId,
      actorCharacterId,
      durationMs:
        entry.type === ACTION_TYPES.SWITCH
          ? 0
          : entry.type === ACTION_TYPES.KIBO_EVENT
            ? scheduling.durationMs
            : (entry.durationMs ?? 600),
      level: selectedDraft.value.level,
    };
  }
  if (entry.type === ACTION_TYPES.SWITCH) {
    Object.assign(draftPatch, {
      targetCharacterId: resolveAlternateActorCharacterId(actorCharacterId),
      note: '切换至其他角色',
    });
  } else if (entry.type === ACTION_TYPES.RESOURCE) {
    Object.assign(draftPatch, {
      resource: 'sp',
      change: 50,
      reason: 'manual-axis-resource',
      note: '手动资源变化',
    });
  } else if (entry.type === ACTION_TYPES.KIBO_EVENT) {
    Object.assign(draftPatch, {
      kiboId: entry.kiboId,
      eventType: entry.eventType ?? 'activation',
      name: entry.label ?? '',
      icon: entry.icon ?? null,
      ...createActionTimingDraftFields(entry, undefined, actorCharacterId),
      note: entry.note ?? '奇波事件标记；效果未接入 calculator。',
    });
  } else if (entry.type === ACTION_TYPES.ENEMY_EVENT) {
    Object.assign(draftPatch, {
      eventType: entry.eventType ?? 'phase',
      note: '敌人阶段标记',
    });
  }
  return {
    actorCharacterId,
    draftPatch: attackInputDrafts[0] ?? {
      ...draftPatch,
      startMs: requestedStartMs,
    },
    draftPatches:
      attackInputDrafts.length > 0
        ? attackInputDrafts
        : [
            {
              ...draftPatch,
              startMs: requestedStartMs,
            },
          ],
    requestedStartMs,
    targetLane,
    resolveDraftPatchesAtStartMs,
  };
}

function createActionTimingDraftFields(
  entry,
  scheduling = resolveWorkbenchActionScheduling(entry),
  actorCharacterId = null
) {
  const planning = scheduling.status === 'planning';
  const variantInputSelection = resolveInitialVariantInputSelection(
    entry,
    actorCharacterId
  );
  return {
    durationFrames: planning ? null : (entry?.durationFrames ?? null),
    timingSource: planning ? scheduling.kind : (entry?.timingSource ?? null),
    timingStatus: planning ? 'unresolved' : (entry?.timingStatus ?? null),
    timingReasons: [
      ...(entry?.timingReasons ?? []),
      ...(planning ? ['planning-duration-not-authoritative'] : []),
    ],
    timingSourceIdentity: entry?.timingSourceIdentity ?? null,
    needsTimingData: planning || (entry?.needsTimingData ?? true),
    controlSubSkillIndex:
      scheduling.selectedSubSkillIndex ?? entry?.controlSubSkillIndex ?? null,
    variantInputSelection,
    actionScheduling: entry?.actionScheduling ?? null,
    sourceEvidenceStatus: entry?.sourceEvidenceStatus ?? null,
    scenarioRuntimeStatus: entry?.scenarioRuntimeStatus ?? null,
    hitOverrides: entry?.hitOverrides ?? null,
  };
}

function resolveInitialVariantInputSelection(entry, actorCharacterId) {
  const characterId = Number(
    actorCharacterId ??
      entry?.actorCharacterId ??
      actionLibraryCharacterId.value
  );
  const mapping = getVerifiedCombatActionMapping({
    type: entry?.type ?? ACTION_TYPES.SKILL,
    actor: { characterId },
    skillId: entry?.skillId,
    actionVariantIndex:
      entry?.actionVariantIndex ?? entry?.damageSegmentIndex ?? 0,
    damageSegmentIndex:
      entry?.actionVariantIndex ?? entry?.damageSegmentIndex ?? 0,
    attackInput: entry?.attackInput ?? null,
    attackSequenceIndex: entry?.attackSequenceIndex ?? null,
  });
  if (!mapping) return null;
  const controlSkillId =
    mapping.actionKind === 'normal-attack'
      ? Number(entry?.attackInput?.controlSkillId)
      : Number(mapping.controlSkillId);
  const contract = getVerifiedDerivedControlContract({
    ownerKind: mapping.ownerKind ?? 'actor',
    ownerId: mapping.ownerId,
    controlSkillId,
  });
  if (contract?.inputSelector?.resolutionStatus !== 'applied') return null;
  const publicVariantIndex = Number(
    entry?.actionVariantIndex ?? entry?.damageSegmentIndex
  );
  const option = contract.inputSelector.options?.find(
    candidate =>
      Number(candidate.publicVariantIndex) === publicVariantIndex &&
      candidate.resolutionStatus === 'applied'
  );
  return option
    ? createActionVariantInputSelection({
        selector: contract.inputSelector,
        option,
      })
    : null;
}

async function previewTimelineEntryPlacement({ entry, laneId, startMs } = {}) {
  const projectSnapshot = project.value;
  const requestSequence = ++actionLibraryPreviewRequestSequence;
  const cacheKey = createTimelineEntryPlacementCacheKey({
    entry,
    laneId,
    startMs,
  });
  let projectCache = timelineEntryPlacementPreviewCache.get(projectSnapshot);
  if (!projectCache) {
    projectCache = new Map();
    timelineEntryPlacementPreviewCache.set(projectSnapshot, projectCache);
  }
  if (!projectCache.has(cacheKey)) {
    recordWorkbenchPerformanceOperation('placementPreviewEvaluation');
    projectCache.set(
      cacheKey,
      evaluateTimelineEntryPlacementPreview({ entry, laneId, startMs })
    );
  }
  const result = await projectCache.get(cacheKey);
  if (
    requestSequence !== actionLibraryPreviewRequestSequence ||
    project.value !== projectSnapshot
  ) {
    return;
  }
  if (!result) {
    clearActionPlacementPreview();
    return;
  }
  lastActionPlacementProposal.value = result.proposal;
  actionPlacementPreview.value = result.preview;
}

async function evaluateTimelineEntryPlacementPreview({
  entry,
  laneId,
  startMs,
} = {}) {
  const request = await createTimelineEntryInsertionRequest({
    entry,
    laneId,
    startMs,
    actionId: 'action-placement-preview',
  });
  if (!request || request.blockedMessage) {
    return null;
  }
  const placement = resolveActionGroupPlacement(
    request.draftPatches.map(patch => createWorkbenchActionDraft(patch)),
    {
      relations: normalizeWorkbenchActionRelations(
        [...actionRelations.value, ...(request.actionRelations ?? [])],
        [...actionDrafts.value, ...request.draftPatches]
      ),
      resolveAtStartMs: request.resolveDraftPatchesAtStartMs,
      requestedLaneId: laneId,
    }
  );
  const requestedActions = placement.actions;
  if (!requestedActions.length) {
    return null;
  }
  return {
    proposal: placement.proposal,
    preview: createActionPlacementPreviewState({
      kind: 'insert',
      proposal: placement.proposal,
      requestedActions,
      label: entry.label ?? '',
      icon: entry.icon ?? null,
    }),
  };
}

function createTimelineEntryPlacementCacheKey({ entry, laneId, startMs }) {
  return [
    actionPlacementMode.value,
    runtimeDiagnosticsRevision.value,
    kiboActionCatalogLoaded.value ? 1 : 0,
    laneId,
    startMs,
    entry?.type ?? '',
    entry?.skillId ?? '',
    entry?.actionKind ?? '',
    entry?.actionVariantIndex ?? '',
    entry?.damageSegmentIndex ?? '',
    entry?.kiboId ?? '',
    entry?.targetCharacterId ?? '',
    entry?.variantInputSelection?.optionIdentity ?? '',
  ].join('|');
}

function previewTimelineFragmentPlacement({ fragment, laneId, startMs } = {}) {
  const instantiation = instantiateWorkbenchTimelineFragment(fragment, {
    targetStartMs: startMs,
    teamSlots: teamSlots.value,
    actorConfigs: actorConfigs.value,
    kiboActionsById: kiboActionCatalogLoaded.value
      ? kiboActionsById.value
      : null,
    existingActions: actionDrafts.value,
    existingRelations: actionRelations.value,
  });
  if (!instantiation.committable) {
    clearActionPlacementPreview();
    return;
  }
  const nextRelations = normalizeWorkbenchActionRelations(
    [...actionRelations.value, ...instantiation.relations],
    [...actionDrafts.value, ...instantiation.actions]
  );
  const proposal = createActionPlacementProposal({
    requestedActions: instantiation.actions,
    relations: nextRelations,
    requestedLaneId: laneId,
  });
  lastActionPlacementProposal.value = proposal;
  actionPlacementPreview.value = createActionPlacementPreviewState({
    kind: 'fragment',
    proposal,
    requestedActions: instantiation.actions,
    label: fragment.name,
  });
}

function copyAction(actionId) {
  if (isCnPlanning.value) return duplicateCnPlanningActions([actionId]);
  const simultaneousActionIds = expandSimultaneousActionIds([actionId]);
  if (simultaneousActionIds.length > 1) {
    const sourceActions = actionDrafts.value.filter(action =>
      simultaneousActionIds.includes(action.id)
    );
    const sourceEndMs = Math.max(
      ...sourceActions.map(
        action => (Number(action.startMs) || 0) + resolveDraftDurationMs(action)
      )
    );
    actionClipboard.value = createWorkbenchActionClipboard(
      actionDrafts.value,
      simultaneousActionIds,
      actionRelations.value
    );
    return Boolean(
      pasteSelectedActions({
        targetStartMs: sourceEndMs + NEW_ACTION_INSERT_GAP_MS,
      })
    );
  }
  const sourceIndex = actionDrafts.value.findIndex(
    action => action.id === actionId
  );
  const sourceAction = actionDrafts.value[sourceIndex];
  if (!sourceAction) {
    return;
  }

  const requestedAction = createWorkbenchActionDraft({
    ...sourceAction,
    id: createNextActionId(),
    startMs: isConstraintAssistedPlacement()
      ? sourceAction.startMs +
        resolveDraftDurationMs(sourceAction) +
        NEW_ACTION_INSERT_GAP_MS
      : clampNumber(
          sourceAction.startMs +
            resolveDraftDurationMs(sourceAction) +
            NEW_ACTION_INSERT_GAP_MS,
          0,
          project.value.time.durationMs
        ),
    note: stripAutoDelayNote(sourceAction.note),
    insertion: null,
    generationBatch: null,
  });
  const proposal = createActionPlacementProposal({
    requestedActions: [requestedAction],
    requestedLaneId: resolveDraftLaneId(requestedAction),
  });
  lastActionPlacementProposal.value = proposal;
  const nextAction = applyConstraintAssistedProposal(proposal, [
    requestedAction,
  ])?.[0];
  if (!nextAction) {
    return false;
  }

  recordWorkbenchHistorySnapshot();
  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  actionDrafts.value = [
    ...actionDrafts.value.slice(0, sourceIndex + 1),
    nextAction,
    ...actionDrafts.value.slice(sourceIndex + 1),
  ];
  selectedActionId.value = nextAction.id;
  syncActionLibraryCharacterIdFromDraft(nextAction);
  applyActionMutationRuntimeSyncRequest({
    actionId: nextAction.id,
    runtimeReviewState,
    selectedActionChanged: true,
    affectedActionIds: [nextAction.id],
  });
  markDraftDirty();
  return true;
}

function copySelectedActions({ actionIds = selectedActionIds.value } = {}) {
  const expandedActionIds = expandSimultaneousActionIds(actionIds);
  const clipboard = createWorkbenchActionClipboard(
    actionDrafts.value,
    expandedActionIds,
    actionRelations.value,
    isCnPlanning.value ? {
      minimumDurationMs:CN_PLANNING_INPUT_STEP_MS,
      resolveActionDurationMs:action=>cnPlanningActions.value.find(item=>item.id===action.id)?.sourceDurationMs??CN_PLANNING_INPUT_STEP_MS,
    } : undefined
  );
  if (!clipboard) {
    return null;
  }

  actionClipboard.value = clipboard;
  return clipboard;
}

function pasteSelectedActions({ targetStartMs = undefined } = {}) {
  const pasteResult = pasteWorkbenchActionClipboard(actionClipboard.value, {
    existingActions: actionDrafts.value,
    existingRelations: actionRelations.value,
    timelineDurationMs: project.value.time.durationMs,
    targetStartMs,
    pasteGapMs: isCnPlanning.value ? CN_PLANNING_INPUT_STEP_MS : NEW_ACTION_INSERT_GAP_MS,
    ...(isCnPlanning.value?{snapTimeMs:snapCnPlanningInputMs,minimumDurationMs:CN_PLANNING_INPUT_STEP_MS}:{}),
    clampToTimeline: !isConstraintAssistedPlacement(),
    createActionId: usedActionIds =>
      createNextActionIdFromUsedIds(usedActionIds),
    createRelationId: usedRelationIds =>
      createNextWorkbenchActionRelationIdFromUsedIds(usedRelationIds),
    normalizeSourceAction: action => ({
      ...action,
      note: stripAutoDelayNote(action.note),
    }),
  });
  if (!pasteResult?.pastedActions?.length) {
    return null;
  }

  if (isCnPlanning.value) {
    pasteResult.pastedActions=pasteResult.pastedActions.map(action=>createWorkbenchActionDraft({...action,startMs:snapCnPlanningInputMs(action.startMs)}));
    if (validateCnPlanningActions(cnPlanning.value, pasteResult.pastedActions, teamSlots.value).length) {
      draftStatus.value = '粘贴动作的来源或角色与当前规划不匹配';
      return null;
    }
    recordWorkbenchHistorySnapshot();
    actionDrafts.value = [...actionDrafts.value, ...pasteResult.pastedActions];
    actionClipboard.value = pasteResult.nextClipboard;
    setWorkbenchActionSelection(pasteResult.selectedActionIds, pasteResult.primaryActionId);
    markDraftDirty();
    return pasteResult;
  }

  let nextRelations = normalizeWorkbenchActionRelations(
    [...actionRelations.value, ...pasteResult.pastedRelations],
    [...actionDrafts.value, ...pasteResult.pastedActions]
  );
  const proposal = createActionPlacementProposal({
    requestedActions: pasteResult.pastedActions,
    relations: nextRelations,
    requestedLaneId: resolveDraftLaneId(pasteResult.pastedActions[0]),
  });
  lastActionPlacementProposal.value = proposal;
  const committedActions = applyConstraintAssistedProposal(
    proposal,
    pasteResult.pastedActions
  );
  if (!committedActions) {
    return null;
  }
  nextRelations = normalizeWorkbenchActionRelations(
    [...actionRelations.value, ...pasteResult.pastedRelations],
    [...actionDrafts.value, ...committedActions]
  );

  recordWorkbenchHistorySnapshot();
  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  actionDrafts.value = [...actionDrafts.value, ...committedActions];
  actionRelations.value = nextRelations;
  actionClipboard.value = pasteResult.nextClipboard;
  setWorkbenchActionSelection(
    pasteResult.selectedActionIds,
    pasteResult.primaryActionId,
    { anchorActionId: pasteResult.primaryActionId }
  );
  selectedActionRelationId.value = '';
  syncActionLibraryCharacterIdFromDraft(
    findActionDraftById(pasteResult.primaryActionId)
  );
  applyActionMutationRuntimeSyncRequest({
    actionId: pasteResult.primaryActionId,
    runtimeReviewState,
    selectedActionChanged: true,
    affectedActionIds: pasteResult.selectedActionIds,
  });
  markDraftDirty();
  return {
    ...pasteResult,
    pastedActions: committedActions,
  };
}

function insertTimelineFragment(
  fragmentId,
  { targetStartMs = frameToMs(timelineCursorFrameIndex.value) } = {}
) {
  const fragment = workbenchTimelineFragments.value.find(
    item => item.id === fragmentId
  );
  const instantiation = instantiateWorkbenchTimelineFragment(fragment, {
    targetStartMs,
    teamSlots: teamSlots.value,
    actorConfigs: actorConfigs.value,
    kiboActionsById: kiboActionCatalogLoaded.value
      ? kiboActionsById.value
      : null,
    existingActions: actionDrafts.value,
    existingRelations: actionRelations.value,
    createActionId: usedActionIds =>
      createNextActionIdFromUsedIds(usedActionIds),
    createRelationId: usedRelationIds =>
      createNextWorkbenchActionRelationIdFromUsedIds(usedRelationIds),
  });
  if (!instantiation.committable) {
    draftStatus.value =
      instantiation.issues[0]?.message ?? '片段身份或来源不兼容';
    return null;
  }

  let nextRelations = normalizeWorkbenchActionRelations(
    [...actionRelations.value, ...instantiation.relations],
    [...actionDrafts.value, ...instantiation.actions]
  );
  const proposal = createActionPlacementProposal({
    requestedActions: instantiation.actions,
    relations: nextRelations,
    requestedLaneId: resolveDraftLaneId(instantiation.actions[0]),
  });
  lastActionPlacementProposal.value = proposal;
  if (!proposal.committable) {
    draftStatus.value =
      proposal.conflicts[0]?.message ?? '片段无法完整放入当前位置';
    return null;
  }
  const committedActions = applyConstraintAssistedProposal(
    proposal,
    instantiation.actions
  );
  if (!committedActions) {
    return null;
  }
  nextRelations = normalizeWorkbenchActionRelations(
    [...actionRelations.value, ...instantiation.relations],
    [...actionDrafts.value, ...committedActions]
  );
  const insertedRelationIds = new Set(
    instantiation.relations.map(relation => relation.id)
  );
  if (
    nextRelations.filter(relation => insertedRelationIds.has(relation.id))
      .length !== instantiation.relations.length
  ) {
    draftStatus.value = '片段关系无法完整落盘';
    return null;
  }

  recordWorkbenchHistorySnapshot();
  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  actionDrafts.value = [...actionDrafts.value, ...committedActions];
  actionRelations.value = nextRelations;
  setWorkbenchActionSelection(
    instantiation.selectedActionIds,
    instantiation.primaryActionId,
    { anchorActionId: instantiation.primaryActionId }
  );
  selectedActionRelationId.value = '';
  syncActionLibraryCharacterIdFromDraft(
    findActionDraftById(instantiation.primaryActionId)
  );
  applyActionMutationRuntimeSyncRequest({
    actionId: instantiation.primaryActionId,
    runtimeReviewState,
    selectedActionChanged: true,
    affectedActionIds: instantiation.selectedActionIds,
  });
  markDraftDirty();
  draftStatus.value = `已插入片段：${fragment.name}`;
  return {
    ...instantiation,
    proposal,
    actions: committedActions,
    relations: instantiation.relations,
  };
}

function deleteSelectedActions({ actionIds = selectedActionIds.value } = {}) {
  if (isCnPlanning.value) {
    const ids = new Set(actionIds);
    if (!actionDrafts.value.some(action => ids.has(action.id))) return false;
    recordWorkbenchHistorySnapshot();
    actionDrafts.value = actionDrafts.value.filter(action => !ids.has(action.id));
    setWorkbenchActionSelection([], '');
    clearCnPlanningActionNotice();
    markDraftDirty();
    return true;
  }
  const requestedActionIds = new Set(expandSimultaneousActionIds(actionIds));
  const affectedActionIds = actionDrafts.value
    .filter(action => requestedActionIds.has(action.id))
    .map(action => action.id);
  if (affectedActionIds.length === 0) {
    return false;
  }

  recordWorkbenchHistorySnapshot();
  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  const firstRemovedIndex = actionDrafts.value.findIndex(action =>
    requestedActionIds.has(action.id)
  );
  actionRelations.value = removeWorkbenchActionRelationsForActions(
    actionRelations.value,
    affectedActionIds
  );
  selectedActionRelationId.value = '';
  actionDrafts.value = actionDrafts.value.filter(
    action => !requestedActionIds.has(action.id)
  );
  const nextIndex = Math.min(firstRemovedIndex, actionDrafts.value.length - 1);
  const nextActionId = actionDrafts.value[nextIndex]?.id ?? '';
  setWorkbenchActionSelection([nextActionId], nextActionId, {
    anchorActionId: nextActionId,
  });
  syncActionLibraryCharacterIdFromDraft(findActionDraftById(nextActionId));
  applyActionMutationRuntimeSyncRequest({
    actionId: nextActionId,
    runtimeReviewState,
    selectedActionChanged: true,
    affectedActionIds,
  });
  markDraftDirty();
  return true;
}

function shiftSelectedActions({
  actionIds = selectedActionIds.value,
  offsetMs = 0,
} = {}) {
  if (isCnPlanning.value) return moveCnPlanningActions({ actionIds, offsetMs });
  return moveSelectedActions({ actionIds, offsetMs });
}

function expandSimultaneousActionIds(actionIds = []) {
  return expandWorkbenchPlacementActionIds({
    actions: actionDrafts.value,
    actionIds,
    actionRelations: actionRelations.value,
    relationKinds: [ACTION_RELATION_KINDS.SIMULTANEOUS],
  });
}

function moveSelectedActions({
  actionIds = selectedActionIds.value,
  primaryActionId = selectedActionId.value,
  offsetMs = 0,
  targetLaneId = null,
} = {}) {
  const request = createMoveActionPlacementRequest({
    actionIds,
    primaryActionId,
    offsetMs,
    targetLaneId,
  });
  if (!request) {
    return false;
  }
  const {
    affectedActionIds,
    editedActionId,
    laneMovePlan,
    nextActions: requestedNextActions,
    proposal,
    requestedActions,
    targetLane,
  } = request;
  const previousAction = findActionDraftById(editedActionId);
  const editSourceFocus = captureActionEditSourceFocus(editedActionId);
  lastActionPlacementProposal.value = proposal;
  const committedActions = applyConstraintAssistedProposal(
    proposal,
    requestedActions
  );
  if (!committedActions) {
    return false;
  }
  const nextActions = isConstraintAssistedPlacement()
    ? replacePlacementActions(actionDrafts.value, committedActions)
    : requestedNextActions;
  const nextActionsById = new Map(
    nextActions.map(action => [action.id, action])
  );
  const changedActionIds = affectedActionIds.filter(actionId => {
    const previous = findActionDraftById(actionId);
    const next = nextActionsById.get(actionId);
    return JSON.stringify(previous) !== JSON.stringify(next);
  });
  if (changedActionIds.length === 0) {
    return false;
  }

  recordWorkbenchHistorySnapshot();
  actionDrafts.value = nextActions;
  setWorkbenchActionSelection(affectedActionIds, editedActionId, {
    anchorActionId: editedActionId,
  });
  const nextAction = findActionDraftById(editedActionId);
  if (previousAction && nextAction) {
    const editPatch = {};
    if (Number(previousAction.startMs) !== Number(nextAction.startMs)) {
      editPatch.startMs = nextAction.startMs;
    }
    if (laneMovePlan?.changesOwner) {
      editPatch.laneId = targetLaneId;
      editPatch.actorCharacterId = Number(targetLane.characterId);
    }
    recordActionEditSource(editedActionId, editPatch, {
      previousAction,
      nextAction,
      focus: editSourceFocus,
    });
  }
  if (laneMovePlan?.changesOwner) {
    actionLibraryCharacterId.value = Number(targetLane.characterId);
  }
  markDraftDirty();
  return true;
}

function createMoveActionPlacementRequest({
  actionIds = selectedActionIds.value,
  primaryActionId = selectedActionId.value,
  offsetMs = 0,
  targetLaneId = null,
} = {}) {
  const availableActionIds = new Set(
    actionDrafts.value.map(action => action.id)
  );
  const requestedActionIds = [...new Set(actionIds)].filter(actionId =>
    availableActionIds.has(actionId)
  );
  const simultaneousActionIds = expandSimultaneousActionIds(requestedActionIds);
  const affectedActionIds = isConstraintAssistedPlacement()
    ? expandWorkbenchPlacementActionIds({
        actions: actionDrafts.value,
        actionIds: simultaneousActionIds,
        actionRelations: actionRelations.value,
      })
    : simultaneousActionIds;
  const editedActionId = affectedActionIds.includes(primaryActionId)
    ? primaryActionId
    : affectedActionIds.includes(selectedActionId.value)
      ? selectedActionId.value
      : (affectedActionIds[0] ?? '');
  if (!editedActionId) {
    return null;
  }

  const targetLane = targetLaneId
    ? resolveWorkbenchTimelineLaneTarget(targetLaneId)
    : null;
  const laneMovePlan = targetLane
    ? createWorkbenchTimelineBatchLaneMovePlan({
        actions: actionDrafts.value,
        actionIds: affectedActionIds,
        primaryActionId: editedActionId,
        targetLane,
        getActionOwnerId: action => action.actorCharacterId,
        getLaneOwnerId: lane => lane.characterId,
      })
    : null;
  if (
    laneMovePlan?.changesOwner &&
    actionRelations.value.some(
      relation =>
        relation.kind === ACTION_RELATION_KINDS.SIMULTANEOUS &&
        simultaneousActionIds.includes(relation.fromActionId)
    )
  ) {
    draftStatus.value = '合击配对不能跨角色槽移动';
    return null;
  }
  const preflightIssues =
    targetLaneId && !laneMovePlan
      ? [
          createPlacementPreflightIssue(
            'placement-lane-move-incompatible',
            '所选动作组不能整体移动到目标轨道'
          ),
        ]
      : [];
  const shifted = isConstraintAssistedPlacement()
    ? null
    : shiftWorkbenchActionDrafts(
        actionDrafts.value,
        affectedActionIds,
        offsetMs,
        project.value.time.durationMs
      );
  let nextActions = shifted?.actions ?? actionDrafts.value;
  if (laneMovePlan?.changesOwner) {
    nextActions = nextActions.map(action =>
      affectedActionIds.includes(action.id)
        ? rebindTimelineActionDraftToCharacter(
            action,
            Number(targetLane.characterId)
          )
        : action
    );
  }

  const requestedOffsetMs = snapMsToFrame(Number(offsetMs) || 0);
  const requestedActions = nextActions
    .filter(action => affectedActionIds.includes(action.id))
    .map(action =>
      isConstraintAssistedPlacement()
        ? {
            ...action,
            startMs: snapMsToFrame(Number(action.startMs) + requestedOffsetMs),
          }
        : action
    );
  const proposal = createActionPlacementProposal({
    requestedActions,
    requestedLaneId: targetLaneId || resolveDraftLaneId(requestedActions[0]),
    preflightIssues,
  });
  return {
    affectedActionIds,
    editedActionId,
    laneMovePlan,
    nextActions,
    proposal,
    requestedActions,
    targetLane,
  };
}

function copyActionBatch(batchId) {
  if(isCnPlanning.value)return duplicateCnPlanningActions(actionDrafts.value.filter(a=>a.generationBatch?.batchId===batchId).map(a=>a.id));
  if (!batchId) {
    return;
  }

  const sourceEntries = actionDrafts.value
    .map((action, index) => ({ action, index }))
    .filter(entry => entry.action.generationBatch?.batchId === batchId);
  if (sourceEntries.length === 0) {
    return;
  }

  const sourceActions = sourceEntries.map(entry => entry.action);
  const sourceMinStartMs = Math.min(
    ...sourceActions.map(action => Math.max(0, Number(action.startMs) || 0))
  );
  const sourceMaxStartMs = Math.max(
    ...sourceActions.map(action => Math.max(0, Number(action.startMs) || 0))
  );
  const sourceMaxEndMs = Math.max(
    ...sourceActions.map(action => {
      const startMs = Math.max(0, Number(action.startMs) || 0);
      return startMs + resolveDraftDurationMs(action);
    })
  );
  const requestedOffsetMs =
    sourceMaxEndMs + NEW_ACTION_INSERT_GAP_MS - sourceMinStartMs;
  const offsetMs = isConstraintAssistedPlacement()
    ? requestedOffsetMs
    : clampNumber(
        requestedOffsetMs,
        -sourceMinStartMs,
        project.value.time.durationMs - sourceMaxStartMs
      );
  const copiedGenerationBatch = createCopiedGenerationBatch(
    sourceActions[0].generationBatch,
    sourceActions.length
  );
  const usedActionIds = new Set(actionDrafts.value.map(action => action.id));
  const copiedActions = sourceActions.map(action =>
    createWorkbenchActionDraft({
      ...action,
      id: createNextActionIdFromUsedIds(usedActionIds),
      startMs: isConstraintAssistedPlacement()
        ? (Number(action.startMs) || 0) + offsetMs
        : clampNumber(
            (Number(action.startMs) || 0) + offsetMs,
            0,
            project.value.time.durationMs
          ),
      note: stripAutoDelayNote(action.note),
      insertion: null,
      generationBatch: copiedGenerationBatch,
    })
  );
  if (copiedActions.length === 0) {
    return;
  }
  const copiedActionIdBySourceId = new Map(
    sourceActions.map((action, index) => [action.id, copiedActions[index].id])
  );
  const sourceActionIdSet = new Set(sourceActions.map(action => action.id));
  const usedRelationIds = new Set(
    actionRelations.value.map(relation => relation.id)
  );
  const copiedRelations = normalizeWorkbenchActionRelations(
    actionRelations.value
      .filter(
        relation =>
          sourceActionIdSet.has(relation.fromActionId) &&
          sourceActionIdSet.has(relation.toActionId)
      )
      .map(relation => ({
        ...relation,
        id: createNextWorkbenchActionRelationIdFromUsedIds(usedRelationIds),
        fromActionId: copiedActionIdBySourceId.get(relation.fromActionId),
        toActionId: copiedActionIdBySourceId.get(relation.toActionId),
      })),
    copiedActions
  );
  let nextRelations = normalizeWorkbenchActionRelations(
    [...actionRelations.value, ...copiedRelations],
    [...actionDrafts.value, ...copiedActions]
  );
  const proposal = createActionPlacementProposal({
    requestedActions: copiedActions,
    relations: nextRelations,
    requestedLaneId: resolveDraftLaneId(copiedActions[0]),
  });
  lastActionPlacementProposal.value = proposal;
  const committedActions = applyConstraintAssistedProposal(
    proposal,
    copiedActions
  );
  if (!committedActions) {
    return false;
  }
  nextRelations = normalizeWorkbenchActionRelations(
    [...actionRelations.value, ...copiedRelations],
    [...actionDrafts.value, ...committedActions]
  );

  recordWorkbenchHistorySnapshot();
  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  const insertIndex = Math.max(...sourceEntries.map(entry => entry.index)) + 1;
  actionDrafts.value = [
    ...actionDrafts.value.slice(0, insertIndex),
    ...committedActions,
    ...actionDrafts.value.slice(insertIndex),
  ];
  actionRelations.value = nextRelations;
  selectedActionId.value = committedActions[0].id;
  syncActionLibraryCharacterIdFromDraft(committedActions[0]);
  applyActionMutationRuntimeSyncRequest({
    actionId: committedActions[0].id,
    runtimeReviewState,
    selectedActionChanged: true,
    affectedActionIds: committedActions.map(action => action.id),
  });
  markDraftDirty();
  return true;
}

function deleteAction(actionId) {
  return deleteSelectedActions({ actionIds: [actionId] });
}

function deleteActionBatch(batchId) {
  if(isCnPlanning.value)return deleteSelectedActions({actionIds:actionDrafts.value.filter(a=>a.generationBatch?.batchId===batchId).map(a=>a.id)});
  if (!batchId) {
    return;
  }

  const batchActionIds = new Set(
    actionDrafts.value
      .filter(action => action.generationBatch?.batchId === batchId)
      .map(action => action.id)
  );
  if (batchActionIds.size === 0) {
    return;
  }

  recordWorkbenchHistorySnapshot();
  const firstRemovedIndex = actionDrafts.value.findIndex(action =>
    batchActionIds.has(action.id)
  );
  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  const selectedWasRemoved = batchActionIds.has(selectedActionId.value);
  actionDrafts.value = actionDrafts.value.filter(
    action => !batchActionIds.has(action.id)
  );

  if (selectedWasRemoved) {
    const nextIndex = Math.min(
      Math.max(0, firstRemovedIndex),
      actionDrafts.value.length - 1
    );
    const nextAction = actionDrafts.value[nextIndex];
    selectedActionId.value = nextAction?.id ?? '';
    syncActionLibraryCharacterIdFromDraft(nextAction);
  }
  applyActionMutationRuntimeSyncRequest({
    actionId: selectedActionId.value,
    runtimeReviewState,
    selectedActionChanged: selectedWasRemoved,
    affectedActionIds: batchActionIds,
  });
  markDraftDirty();
}

function alignActionBatch({ batchId, startMs }) {
  const targetStartMs = Number(startMs);
  if (!batchId || !Number.isFinite(targetStartMs)) {
    return;
  }

  const batchActions = actionDrafts.value.filter(
    action => action.generationBatch?.batchId === batchId
  );
  if (batchActions.length === 0) {
    return;
  }

  const minStartMs = Math.min(
    ...batchActions.map(action => Math.max(0, Number(action.startMs) || 0))
  );
  shiftActionBatch({
    batchId,
    offsetMs: targetStartMs - minStartMs,
  });
}

function shiftActionBatch({ batchId, offsetMs }) {
  if(isCnPlanning.value)return moveCnPlanningActions({actionIds:actionDrafts.value.filter(a=>a.generationBatch?.batchId===batchId).map(a=>a.id),offsetMs:Number(offsetMs)});
  const offset = Number(offsetMs);
  if (!batchId || !Number.isFinite(offset) || offset === 0) {
    return;
  }

  const batchActions = actionDrafts.value.filter(
    action => action.generationBatch?.batchId === batchId
  );
  if (batchActions.length === 0) {
    return;
  }

  const minStartMs = Math.min(
    ...batchActions.map(action => Math.max(0, Number(action.startMs) || 0))
  );
  const maxStartMs = Math.max(
    ...batchActions.map(action => Math.max(0, Number(action.startMs) || 0))
  );
  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  const selectedActionInBatch = batchActions.some(
    action => action.id === selectedActionId.value
  );
  const affectedActionIds = batchActions.map(action => action.id);
  const appliedOffsetMs = isConstraintAssistedPlacement()
    ? snapMsToFrame(offset)
    : clampNumber(
        offset,
        -minStartMs,
        project.value.time.durationMs - maxStartMs
      );
  if (appliedOffsetMs === 0) {
    return;
  }

  let nextActions = actionDrafts.value.map(action => {
    if (action.generationBatch?.batchId !== batchId) {
      return action;
    }

    const nextStartMs = isConstraintAssistedPlacement()
      ? snapMsToFrame((Number(action.startMs) || 0) + appliedOffsetMs)
      : clampNumber(
          (Number(action.startMs) || 0) + appliedOffsetMs,
          0,
          project.value.time.durationMs
        );
    const nextAction = createWorkbenchActionDraft({
      ...action,
      ...clearInsertionForManualEdit(action),
      startMs: Math.max(0, nextStartMs),
    });
    return isConstraintAssistedPlacement()
      ? { ...nextAction, startMs: nextStartMs }
      : nextAction;
  });
  const requestedActions = nextActions.filter(action =>
    affectedActionIds.includes(action.id)
  );
  const proposal = createActionPlacementProposal({
    requestedActions,
    requestedLaneId: resolveDraftLaneId(batchActions[0]),
  });
  lastActionPlacementProposal.value = proposal;
  const committedActions = applyConstraintAssistedProposal(
    proposal,
    requestedActions
  );
  if (!committedActions) {
    return false;
  }
  if (isConstraintAssistedPlacement()) {
    nextActions = replacePlacementActions(actionDrafts.value, committedActions);
  }
  if (
    affectedActionIds.every(actionId => {
      const previous = findActionDraftById(actionId);
      const next = nextActions.find(action => action.id === actionId);
      return JSON.stringify(previous) === JSON.stringify(next);
    })
  ) {
    return false;
  }
  recordWorkbenchHistorySnapshot();
  actionDrafts.value = nextActions;
  applyActionMutationRuntimeSyncRequest({
    fallbackActionId: selectedActionId.value,
    runtimeReviewState,
    selectedActionChanged: selectedActionInBatch,
    affectedActionIds,
  });
  markDraftDirty();
  return true;
}

function loadCnBossExample(exampleId) {
  const current = createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState());
  const next = createWorkbenchScenarioDraftSnapshot(
    withPublicBetaDefaultCrit(createCnBossReleaseDraft(current, exampleId, CN_NEW_PLANNING_CATALOG))
  );
  const label=CN_BOSS_RELEASE_EXAMPLES.find(item=>item.id===exampleId)?.label ?? '空白小玉方案';
  const result=addWorkbenchScenarioFromDraft(scenarioWorkspace.value,current,next,label);
  if(!result.changed) { draftStatus.value=`方案数量已达上限（${MAX_WORKBENCH_SCENARIOS}），请先导出或删除不用的方案。`;return false; }
  const applied = applyWorkspaceScenarioMutation(result, '已新建固定 Boss 方案');
  if (applied) {
    requestCnInitialFullCalculationIfNeeded();
  }
  return applied;
}

function enterCnPlanning() {
  if (actionDrafts.value.length) {
    draftStatus.value = '请先新建空方案，当前动作不会被覆盖';
    return false;
  }
  cnPlanning.value = normalizeCnPlanning({mode:CN_PLANNING_MODE,source:CN_NEW_PLANNING_CATALOG});
  if (cnPlanningSource.value.status !== 'ready') {
    draftStatus.value = `来源不可用：${cnPlanningSource.value.issues.join('；')}`;
    return;
  }
  teamSlots.value = teamSlots.value.map(slot => ({ ...slot, characterId: null }));
  selection.value = { ...selection.value, characterId: cnPlanningSource.value.hero.characterId, skillId: cnPlanningSource.value.action.skillId };
  actionDrafts.value = [];
  selectedActionId.value = '';
  selectedActionIds.value = [];
  actionRelations.value = [];
  runtimeSampleCaptures.value = [];
  draftStatus.value = `${cnPlanningVersionLabel.value}规划已开启，请选择当前来源角色和动作`;
}

function leaveCnPlanning() {
  if (IS_CN_BOSS_RELEASE) return;
  if (actionDrafts.value.length && !globalThis.confirm?.('离开规划将清空本方案动作；请先保存。继续？')) return;
  cnPlanning.value = normalizeCnPlanning(null);
  actionDrafts.value = [];
  selectedActionId.value = '';
  selectedActionIds.value = [];
  startLegacyMechanicsLoad();
  draftStatus.value = '二测历史预览；本方案动作已清空';
}

function cancelCnPlanningAppends({preserveStatus=false}={}){
  const count=cnAppendQueue.value.length+(cnNormalChainRunning.value?1:0)+(cnHandoffVerifyRunning.value?1:0);
  cnNormalChainSequence++;cnNormalChainJob?.cancel();cnNormalChainJob=null;cnNormalChainRunning.value=false;
  cnHandoffVerifySequence++;cnHandoffVerifyJob?.cancel();cnHandoffVerifyJob=null;cnHandoffVerifyRunning.value=false;
  cnAppendQueue.value=[];cnAppendCompletion.clear();
  if(count&&!preserveStatus)draftStatus.value=`已取消剩余 ${count} 条追加；有未保存改动`;
}
function resolveCnActionAppendQuery(entry){
  const hero=cnPlanningActiveHero.value;
  if(!hero||!entry)return null;
  const heroAction=hero.actions.find(action=>Number(entry.skillId)===action.skillId);
  if(!heroAction)return null;
  const entryType=cnPlanningTimelineEntries.value.find(item=>item.skillId===entry.skillId)?.type??'skill';
  const actorId=`actor-${hero.characterId}`;
  const petId=cnPlanningPetByCharacter.value[hero.characterId]?.petId??null;
  const petInstanceId=entryType==='kiboEvent'&&petId!=null?`pet:${actorId}:${petId}`:undefined;
  return buildCnHandoffQuery({
    actions:actionDrafts.value,
    type:entryType,
    actionKind:heroAction.actionKind,
    inputType:heroAction.inputType,
    skillId:entry.skillId,
    actorCharacterId:hero.characterId,
    petInstanceId,
  });
}
function requestCnPlanningAction(entry){
  // Queue only the append gesture. Explicit drops/edits keep their exact input;
  // a pending report must never supply a fake duration for the next click.
  if (cnStaticFirstPlanning.value) {
    if (cnNormalChainRunning.value || cnHandoffVerifyRunning.value || cnAppendQueue.value.length) {
      cnAppendQueue.value=[...cnAppendQueue.value,{kind:'action',entry:{skillId:entry.skillId,normalAttackMode:entry.normalAttackMode},
        characterId:cnPlanningActiveHero.value?.characterId,scenarioId:scenarioWorkspace.value.activeScenarioId}];
      return true;
    }
    return addCnPlanningAction(entry);
  }
  const isNormalChain=entry?.normalAttackMode==='chain'&&entry?.skillId===cnPlanningNormalChainDefinition.value?.entrySkillId;
  const query=actionDrafts.value.length&&!isNormalChain?resolveCnActionAppendQuery(entry):null;
  const cooldownMs=cnPlanningActiveHero.value?.characterId===101010?cnPlanningSource.value.catalog?.calculationSupport?.skillProfiles?.[entry?.skillId]?.cooldownMs:null;
  const settledGuide=query?resolveCnPreferredHandoffGuide(query,{cooldownMs}):null;
  const resolvedByStatic=settledGuide?.source==='static-catalog'||settledGuide?.skipVerification===true;
  const needsHandoffVerify=Boolean(
    actionDrafts.value.length&&!isNormalChain&&query&&!isCnHandoffGuideSettled(settledGuide)&&
    typeof Worker==='function'&&cnPlanningCalculationSupport.value.supported
  );
  if(cnNormalChainRunning.value||cnHandoffVerifyRunning.value||cnAppendQueue.value.length||needsHandoffVerify||
    (!resolvedByStatic&&actionDrafts.value.length&&typeof Worker==='function'&&cnPlanningCalculationSupport.value.supported&&
    cnTimelineReportKey.value!==cnTimelineInputKey.value)){
    cnAppendQueue.value=[...cnAppendQueue.value,{kind:'action',entry:{skillId:entry.skillId,normalAttackMode:entry.normalAttackMode},
      characterId:cnPlanningActiveHero.value?.characterId,scenarioId:scenarioWorkspace.value.activeScenarioId}];
    return true;
  }
  return addCnPlanningAction(entry);
}
function resolveCnPetCommandFallback({ characterId, actorId, petId, petInstanceId, skillId, currentReport }) {
  const petSelection = cnPlanningPetByCharacter.value[characterId] ?? null;
  const pet = petSelection?.petId != null
    ? cnPlanningPets.value.find(row => Number(row.id) === Number(petSelection.petId)) ?? null
    : null;
  if (!petSelection || !pet || petId == null) {
    return { startMs: null, blockedReason: '角色未出战奇波，请先在奇波轨选择出战奇波。' };
  }
  const observationMs = Math.max(0, Number(timelineDurationMs.value) || 0);
  const ceilStep = ms => Math.ceil(Math.max(0, ms) / CN_PLANNING_INPUT_STEP_MS) * CN_PLANNING_INPUT_STEP_MS;
  const nextStepAfter = ms =>
    Math.floor(Math.max(0, ms) / CN_PLANNING_INPUT_STEP_MS) * CN_PLANNING_INPUT_STEP_MS + CN_PLANNING_INPUT_STEP_MS;

  const rawIntervals = cnPlanningControlledActorTimeline.value?.intervals ?? [];
  const controlledIntervals = rawIntervals.length
    ? rawIntervals
        .filter(interval => interval.actorId === actorId)
        .map(interval => ({
          startMs: Math.max(0, Number(interval.startMs) || 0),
          endMs: Number.isFinite(Number(interval.endMs)) ? Number(interval.endMs) : observationMs,
        }))
        .sort((a, b) => a.startMs - b.startMs)
    : (cnPlanningSwitchState.value.initialActorId === actorId || cnPlanningActors.value.length <= 1
        ? [{ startMs: 0, endMs: observationMs }]
        : []);

  const isControlledAt = timeMs =>
    controlledIntervals.some(interval =>
      timeMs >= interval.startMs &&
      (interval.endMs >= observationMs ? timeMs <= interval.endMs : timeMs < interval.endMs)
    );

  const alignToControlledWindow = minMs => {
    const startFloor = ceilStep(minMs);
    for (const interval of controlledIntervals) {
      const candidate = Math.max(startFloor, ceilStep(interval.startMs));
      if (candidate > observationMs) continue;
      if (interval.endMs >= observationMs ? candidate <= interval.endMs : candidate < interval.endMs) {
        return candidate;
      }
    }
    return null;
  };

  const priorUserQs = actionDrafts.value
    .filter(action =>
      action.type === 'skill' &&
      Number(action.actorCharacterId) === Number(characterId) &&
      Number(action.skillId) === Number(skillId)
    )
    .sort((a, b) => a.startMs - b.startMs);
  const afterLastUserQMs = priorUserQs.length
    ? priorUserQs.at(-1).startMs + CN_PLANNING_INPUT_STEP_MS
    : 0;

  const reportPetInst = currentReport?.nativePets?.instances?.find(row => row.instanceId === petInstanceId) ?? null;
  const reportPetSeries = currentReport?.resourceCurves?.petSp?.series?.find(row => row.petInstanceId === petInstanceId) ?? null;
  const reportCooldownReadiness = (currentReport?.cooldownReadiness ?? []).find(
    row => row.petInstanceId === petInstanceId && (!row.actorId || row.actorId === actorId)
  ) ?? null;
  const reportCooldownWindows = (currentReport?.nativePets?.cooldownWindows ?? []).filter(
    row => row.ownerId === petInstanceId && (row.slot === 205 || row.slot === 206)
  );
  const reportCooldownBars = (currentReport?.timelineOverlays?.cooldownBars ?? []).filter(
    row => row.actorId === actorId && Number(row.petId) === Number(petId) && (row.skillSlot === 205 || row.skillSlot === 206)
  );
  const reportHasCurrentPet = Boolean(
    currentReport &&
    (reportPetInst || reportPetSeries || reportCooldownReadiness || reportCooldownWindows.length || reportCooldownBars.length)
  );

  if (reportHasCurrentPet) {
    let minReadyMs = afterLastUserQMs;
    if (reportCooldownReadiness) {
      if (reportCooldownReadiness.nextReadyAtMs === null) {
        return { startMs: null, blockedReason: '当前观察窗口内奇波特技冷却尚未恢复，请调整动作或观察范围。' };
      }
      if (Number.isFinite(reportCooldownReadiness.nextReadyAtMs)) {
        minReadyMs = Math.max(minReadyMs, reportCooldownReadiness.nextReadyAtMs);
      }
    }
    for (const win of reportCooldownWindows) {
      if (win.closed === false) {
        return { startMs: null, blockedReason: '当前观察窗口内奇波特技冷却尚未恢复，请调整动作或观察范围。' };
      }
      if (Number.isFinite(win.endMs)) {
        minReadyMs = Math.max(minReadyMs, win.endMs);
      }
    }
    for (const bar of reportCooldownBars) {
      if (Number.isFinite(bar.readyMs)) {
        if (bar.readyMs > observationMs) {
          return { startMs: null, blockedReason: '当前观察窗口内奇波特技冷却尚未恢复，请调整动作或观察范围。' };
        }
        minReadyMs = Math.max(minReadyMs, bar.readyMs);
      }
    }

    const stopsByCastId = new Map((currentReport.nativePets?.stops ?? []).map(row => [row.nativePetCastId, row]));
    const blockingPetStarts = (currentReport.nativePets?.receipts ?? []).filter(
      row =>
        row.kind === 'native-pet-skill-start' &&
        row.nativePetInstanceId === petInstanceId &&
        (row.slot === 205 || row.slot === 206 || row.slot === CN_PET_JOINT_STRIKE_SLOT)
    );
    for (const cast of blockingPetStarts) {
      const stop = stopsByCastId.get(cast.nativePetCastId);
      if (!stop || !Number.isFinite(stop.timeMs)) {
        return { startMs: null, blockedReason: '当前观察窗口内奇波仍在施放特技或合击，暂无法再次释放。' };
      }
      minReadyMs = Math.max(minReadyMs, stop.timeMs);
    }

    const maxSp = Number(reportPetSeries?.maxSp ?? reportPetInst?.maxSp ?? resolveCnPlanningPetMaxSp(pet, petSelection));
    if (reportPetSeries && Number.isFinite(maxSp) && maxSp > 0) {
      const points = Array.isArray(reportPetSeries.points) && reportPetSeries.points.length
        ? reportPetSeries.points
        : [{ timeMs: 0, value: Number(reportPetSeries.initialSp ?? 0) }];
      const petSpStateAt = timeMs => {
        let value = Number(reportPetSeries.initialSp ?? points[0]?.value ?? 0);
        let transitionTimeMs = 0;
        for (const point of points) {
          if (point.timeMs <= timeMs) {
            value = Number(point.value);
            transitionTimeMs = Number(point.timeMs);
          } else {
            break;
          }
        }
        return { value, transitionTimeMs };
      };

      const minGridMs = ceilStep(minReadyMs);
      const candidates = new Set();
      if (minGridMs <= observationMs) candidates.add(minGridMs);
      const firstControlled = alignToControlledWindow(minGridMs);
      if (firstControlled != null) candidates.add(firstControlled);
      for (const interval of controlledIntervals) {
        if (interval.startMs >= minReadyMs) {
          const t = ceilStep(interval.startMs);
          if (t <= observationMs) candidates.add(t);
        }
      }
      for (const point of points) {
        if (Number(point.value) < maxSp) continue;
        const t = point.timeMs <= 0 ? 0 : nextStepAfter(point.timeMs);
        if (t >= minGridMs && t <= observationMs) candidates.add(t);
      }

      const orderedCandidates = [...candidates].sort((a, b) => a - b);
      for (const candidateMs of orderedCandidates) {
        if (!isControlledAt(candidateMs)) continue;
        const spState = petSpStateAt(candidateMs);
        if (spState.value >= maxSp && (spState.transitionTimeMs === 0 || spState.transitionTimeMs < candidateMs)) {
          return {
            startMs: candidateMs,
            note: candidateMs === 0
              ? '已按当前奇波就绪时刻加入（0.00s）'
              : `已按当前奇波冷却与能量就绪时刻加入（${(candidateMs / 1000).toFixed(2)}s）`,
          };
        }
      }
      return {
        startMs: null,
        blockedReason: '当前观察窗口内奇波能量尚未满，请调整动作、提高初始能量或拖动到指定时刻。',
      };
    }

    const readyMs = alignToControlledWindow(minReadyMs);
    if (readyMs == null) {
      return { startMs: null, blockedReason: '当前观察窗口内搭档角色无可用前台窗口，请调整切人或观察范围。' };
    }
    return {
      startMs: readyMs,
      note: `已按当前奇波就绪时刻加入（${(readyMs / 1000).toFixed(2)}s）`,
    };
  }

  const maxSp = resolveCnPlanningPetMaxSp(pet, petSelection);
  const initialSp = Number(petSelection?.initialSp ?? 0);
  const hasFullInitialSp = Number.isFinite(maxSp) && maxSp > 0 && initialSp >= maxSp;
  const candidateMs = alignToControlledWindow(afterLastUserQMs);
  if (candidateMs == null) {
    return { startMs: null, blockedReason: '搭档的角色当前无前台窗口，请先安排切人或拖动到前台窗口。' };
  }
  if (priorUserQs.length > 0) {
    return {
      startMs: candidateMs,
      note: `已有前置奇波特技，实际冷却与回能待核心计算确认；已按候选时刻加入（${(candidateMs / 1000).toFixed(2)}s），可拖动调整`,
    };
  }
  if (!hasFullInitialSp) {
    return {
      startMs: candidateMs,
      note: `奇波初始能量未满（${initialSp}/${maxSp ?? '?'}），实际可释放时刻待核心计算确认；已按候选时刻加入（${(candidateMs / 1000).toFixed(2)}s），可拖动调整`,
    };
  }
  return {
    startMs: candidateMs,
    note: `已按前台并行候选加入奇波特技（${(candidateMs / 1000).toFixed(2)}s），计算后确认实测准入`,
  };
}

function addCnPlanningAction(entry,options={}) {
  if (IS_CN_BOSS_RELEASE && !isCnBossReleaseActionAllowed(cnPlanningActiveHero.value?.characterId,entry?.skillId,cnPlanning.value.source?.sourceSnapshotId)) return false;
  const heroAction=cnPlanningActiveHero.value?.actions.find(action => Number(entry?.skillId) === action.skillId);
  if (cnPlanningSource.value.status !== 'ready' || !cnPlanningActorSelected.value || !heroAction) return false;
  const currentReport=cnTimelineReportKey.value===cnTimelineInputKey.value?cnTimelineReport.value:null;
  const cooldownReadiness=currentReport?.cooldownReadiness??[];
  const cooldownReady=cooldownReadiness.find(row=>row.inputSkillId===entry.skillId);
  if(options.startMs==null&&cooldownReady&&cooldownReady.nextReadyAtMs===null){
    const reason='当前观察窗口内该技能冷却尚未恢复，请调整动作或观察范围。';
    draftStatus.value=reason;
    showCnPlanningActionNotice(reason);
    return false;
  }
  if(entry.normalAttackMode==='chain'&&entry.skillId===cnPlanningNormalChainDefinition.value?.entrySkillId){
    void addCnNormalChain({...options,skillId:entry.skillId});return true;
  }
  const entryType=cnPlanningTimelineEntries.value.find(item=>item.skillId===entry.skillId)?.type??'skill';
  const actorId=`actor-${cnPlanningActiveHero.value.characterId}`;
  const petId=cnPlanningPetByCharacter.value[cnPlanningActiveHero.value.characterId]?.petId??null;
  const petInstanceId=entryType==='kiboEvent'&&petId!=null?`pet:${actorId}:${petId}`:undefined;
  const handoffGuides=cnActiveHandoffGuides.value;
  const activePrefixKey=cnActiveHandoffPrefixKey.value;
  const handoffQuery=options.startMs==null?buildCnHandoffQuery({
    actions:actionDrafts.value,
    type:entryType,
    actionKind:heroAction.actionKind,
    inputType:heroAction.inputType,
    skillId:entry.skillId,
    actorCharacterId:cnPlanningActiveHero.value.characterId,
    petInstanceId,
  }):null;
  const suggestionProjectedActions=entryType==='kiboEvent'
    ? cnPlanningActions.value.filter(action=>{
        if(action.type!=='kiboEvent')return true;
        if(action.sourceTriggeredFragment&&!action.pairedJointAttack)return false;
        return Boolean(currentReport);
      })
    : cnPlanningActions.value;
  let suggestion=resolveCnPlanningAppendSuggestion({
    actions:actionDrafts.value,
    projectedActions:suggestionProjectedActions,
    startMs:options.startMs,
    skillId:entry.skillId,
    type:entryType,
    actionKind:heroAction.actionKind,
    inputType:CN_HANDOFF_INPUT_TYPES[heroAction.actionKind]??(Number.isInteger(heroAction.inputType)&&CN_HANDOFF_NUMERIC_INPUT_TYPES.has(heroAction.inputType)?heroAction.inputType:undefined),
    actorId,
    petInstanceId,
    report:currentReport,
    baseline:cnPlanningExecutionBaseline.value,
    baselinesByCharacter:cnPlanningBaselinesByCharacter.value,
    observationMs:timelineDurationMs.value,
    staticHandoffCatalog:isPublicCnPlanning.value,
    handoffGuides,
    prefixKey:activePrefixKey||undefined,
    handoffQuery,
    sourceSnapshotId:cnPlanning.value.source?.sourceSnapshotId,
    cooldownReadiness,
    cooldownMs:cnPlanningActiveHero.value.characterId===101010?cnPlanningSource.value.catalog?.calculationSupport?.skillProfiles?.[entry.skillId]?.cooldownMs:null,
  });
  let petFallbackNote='';
  if(
    options.startMs==null&&
    entryType==='kiboEvent'&&
    heroAction.actionKind==='pet-command'&&
    suggestion.source!=='safe'&&
    suggestion.source!=='admission'&&
    suggestion.guide?.status!=='blocked'
  ){
    const petFallback=resolveCnPetCommandFallback({
      characterId:cnPlanningActiveHero.value.characterId,
      actorId,
      petId,
      petInstanceId,
      skillId:entry.skillId,
      currentReport,
    });
    if(petFallback.startMs==null){
      const reason=petFallback.blockedReason||formatCnHandoffBlockedReason(suggestion.reasons);
      draftStatus.value=reason;
      showCnPlanningActionNotice(reason);
      return false;
    }
    suggestion={...suggestion,startMs:petFallback.startMs};
    petFallbackNote=petFallback.note??'';
  }
  const alignedStartMs = alignCnAppendStartMs(suggestion.startMs, timelineDurationMs.value, CN_PLANNING_INPUT_STEP_MS);
  if(alignedStartMs==null){
    const reason=formatCnHandoffBlockedReason(suggestion.reasons);
    draftStatus.value=reason;
    showCnPlanningActionNotice(reason);
    return false;
  }
  const id = createNextActionId();
  const draft = createCnPlanningActionDraft({ id,
    catalog: cnPlanningSource.value.catalog, characterId: cnPlanningActiveHero.value.characterId, skillId: entry.skillId,
    normalInputMode: entry.normalAttackMode === 'single' ? 'tap' : null,
    startMs: alignedStartMs });
  recordWorkbenchHistorySnapshot();
  if(!actionDrafts.value.length&&draft.skillId===cnPlanningSource.value.catalog?.calculationSupport?.entryReference?.skillId&&
      cnPlanningSwitchPlan.value.enabled&&!cnPlanningSwitchPlan.value.exits.length)
    projectTransport.value={...projectTransport.value,cnPlayerSwitchPlan:{...cnPlanningSwitchPlan.value,initialControlled:'external'}};
  actionDrafts.value = [...actionDrafts.value, draft];
  selectedActionId.value = id;
  selectedActionIds.value = [id];
  clearCnPlanningActionNotice();
  markDraftDirty({preserveCnAppendQueue:options.queuedAppend===true});
  if(options.handoffFallbackNote)draftStatus.value=options.handoffFallbackNote;
  else if(petFallbackNote)draftStatus.value=petFallbackNote;
  else if(options.startMs==null&&actionDrafts.value.length>1&&suggestion.source==='safe')draftStatus.value=`已按不丢伤最佳衔接加入（${(draft.startMs/1000).toFixed(2)}s）`;
  else if(options.startMs==null&&actionDrafts.value.length>1&&suggestion.source==='effect-safe')draftStatus.value=`已按保效果最佳衔接加入（${(draft.startMs/1000).toFixed(2)}s）`;
  else if(options.startMs==null&&actionDrafts.value.length>1&&suggestion.source==='cooldown-aligned')draftStatus.value=`已按冷却就绪最佳衔接加入（${(draft.startMs/1000).toFixed(2)}s）`;
  else if(options.startMs==null&&suggestion.source==='admission')draftStatus.value=`已按可释放时刻加入（${(draft.startMs/1000).toFixed(2)}s）`;
  else if(options.startMs==null&&suggestion.guide?.skipVerification)draftStatus.value=`已按${suggestion.source==='natural-stop'?'自然停点':'保守建议'}落点（${(draft.startMs/1000).toFixed(2)}s），后台占轴校验中`;
  else if(options.startMs==null&&suggestion.guide&&suggestion.status==='unknown')draftStatus.value=`衔接保伤证据待确认，已按${suggestion.source==='natural-stop'?'自然停点':'保守建议'}加入（${(draft.startMs/1000).toFixed(2)}s）`;
  return true;
}

function resolveCnStaticNormalChainSpanMs(plan) {
  if (!plan || plan.status !== 'ready' || !Array.isArray(plan.actions) || !plan.actions.length) return null;
  const firstStart = Number(plan.actions[0]?.startMs);
  const lastIdx = plan.actions.length - 1;
  const lastStart = Number(plan.actions[lastIdx]?.startMs);
  const lastHint = plan.presentationHints?.[lastIdx] ?? plan.route?.[lastIdx] ?? null;
  const lastDur =
    Number.isFinite(lastHint?.bestCutoffDeltaMs) && lastHint.bestCutoffDeltaMs > 0
      ? lastHint.bestCutoffDeltaMs
      : (Number.isFinite(lastHint?.naturalDurationMs) && lastHint.naturalDurationMs > 0
          ? lastHint.naturalDurationMs
          : CN_PLANNING_INPUT_STEP_MS);
  if (!Number.isFinite(firstStart) || !Number.isFinite(lastStart)) return null;
  return Math.max(CN_PLANNING_INPUT_STEP_MS, lastStart + lastDur - firstStart);
}

function resolveCnStaticNormalChainContext({
  startMs = null,
  skillId = null,
  ids = [],
  autoStart = startMs == null,
  actions = actionDrafts.value,
} = {}) {
  const resolveStaticNormalChain =
    Object.prototype.hasOwnProperty.call(cnPlanningTimelineApi, 'resolveCnStaticNormalChainPlan') &&
    typeof cnPlanningTimelineApi.resolveCnStaticNormalChainPlan === 'function'
      ? cnPlanningTimelineApi.resolveCnStaticNormalChainPlan
      : null;
  if (!cnStaticFirstPlanning.value || !resolveStaticNormalChain) return null;
  const characterId = cnPlanningActiveHero.value?.characterId;
  const def = cnPlanningNormalChainDefinition.value;
  if (!Number.isSafeInteger(characterId) || !def) return null;
  const resolvedSkillId = Number(skillId ?? def.entrySkillId);
  if (!Number.isSafeInteger(resolvedSkillId)) return null;
  const actorId = `actor-${characterId}`;
  const key = cnTimelineInputKey.value;
  const report = cnTimelineReport.value ?? null;
  const isCurrent = cnTimelineReportKey.value === key;
  const currentReport = isCurrent ? report : null;
  let staticStartMs = startMs;
  if (staticStartMs == null) {
    if (!actions.length) {
      staticStartMs = 0;
    } else {
      const handoffQuery = buildCnHandoffQuery({
        actions,
        type: 'skill',
        actionKind: 'normal-attack',
        inputType: 1,
        skillId: resolvedSkillId,
        actorCharacterId: characterId,
        gesture: 'tap',
      });
      const suggestion = resolveCnPlanningAppendSuggestion({
        actions,
        projectedActions: cnPlanningActions.value,
        actorId,
        skillId: resolvedSkillId,
        inputType: 1,
        actionKind: 'normal-attack',
        report: currentReport,
        baseline: cnPlanningExecutionBaseline.value,
        baselinesByCharacter: cnPlanningBaselinesByCharacter.value,
        observationMs: timelineDurationMs.value,
        staticHandoffCatalog: isPublicCnPlanning.value,
        handoffGuides: cnActiveHandoffGuides.value,
        prefixKey: cnActiveHandoffPrefixKey.value || undefined,
        handoffQuery,
        sourceSnapshotId: cnPlanning.value.source?.sourceSnapshotId,
      });
      if (suggestion.startMs == null) {
        return {
          status: 'blocked',
          reason: formatCnHandoffBlockedReason(suggestion.reasons),
        };
      }
      staticStartMs = suggestion.startMs;
    }
  }
  const petCommands = (actions ?? []).filter(a => a && (a.type === 'kiboEvent' || a.origin?.field === 'petCommand'));
  return resolveStaticNormalChain({
    planning: cnPlanning.value,
    actions,
    report,
    current: isCurrent,
    reportContextKey: cnTimelineReportContextKey.value,
    contextKey: cnHandoffContextKey.value,
    stanceWindows: report?.stanceWindows,
    characterId,
    skillId: resolvedSkillId,
    startMs: staticStartMs,
    autoStart,
    ids,
    teamSlots: teamSlots.value,
    initialActorId: cnPlanningSwitchState.value.initialActorId,
    petDeployments: cnPlanningPetDeployments.value,
    petCommands,
    observationMs: timelineDurationMs.value,
    baseline: cnPlanningExecutionBaseline.value,
    baselinesByCharacter: cnPlanningBaselinesByCharacter.value,
  });
}

async function addCnNormalChain({startMs,skillId}={}){
  const sequence=++cnNormalChainSequence,key=cnTimelineInputKey.value,scenarioId=scenarioWorkspace.value.activeScenarioId;
  const characterId=cnPlanningActiveHero.value.characterId,limit=cnPlanningNormalChainDefinition.value.maxInputs;
  const resolvedSkillId=Number(skillId??cnPlanningNormalChainDefinition.value.entrySkillId);
  const used=new Set(actionDrafts.value.map(a=>a.id)),ids=Array.from({length:limit},()=>createNextActionIdFromUsedIds(used));
  const actorId=`actor-${characterId}`;
  const handoffQuery=startMs==null&&actionDrafts.value.length?buildCnHandoffQuery({
    actions:actionDrafts.value,
    type:'skill',
    actionKind:'normal-attack',
    inputType:1,
    skillId:resolvedSkillId,
    actorCharacterId:characterId,
    gesture:'tap',
  }):null;
  let resolvedStartMs=startMs;
  if (cnStaticFirstPlanning.value) {
    const staticPlan = resolveCnStaticNormalChainContext({
      startMs: resolvedStartMs,
      skillId: resolvedSkillId,
      ids,
      autoStart: resolvedStartMs == null,
    });
    if(staticPlan?.status==='blocked'){
      const reason=staticPlan.reason||(
        Number.isFinite(staticPlan.nextReadyMs)
          ? `普攻连段未写入：当前时点不可起手；下个可用时点为 ${(staticPlan.nextReadyMs/1000).toFixed(2)}s`
          : '普攻连段未写入：当前时点不可起手。'
      );
      draftStatus.value=reason;
      showCnPlanningActionNotice(reason);
      cancelCnPlanningAppends({preserveStatus:true});
      flushCnAppendCompletionsIfIdle();
      return;
    }
    if(staticPlan?.status==='ready'&&Array.isArray(staticPlan.actions)&&staticPlan.actions.length){
      const actions=staticPlan.actions.map(a => {
        const aligned = alignCnAppendStartMs(a.startMs, timelineDurationMs.value, CN_PLANNING_INPUT_STEP_MS);
        return aligned != null && aligned !== a.startMs ? { ...a, startMs: aligned } : a;
      });
      recordWorkbenchHistorySnapshot();
      actionDrafts.value=[...actionDrafts.value,...actions.map(a=>createWorkbenchActionDraft(a))];
      selectedActionId.value=actions[0].id;
      selectedActionIds.value=actions.map(a=>a.id);
      clearCnPlanningActionNotice();
      markDraftDirty({preserveCnAppendQueue:true});
      draftStatus.value=`已排入完整普攻连段（${actions.length}段），可整组移动或选择单段调整。`;
      flushCnAppendCompletionsIfIdle();
      return;
    }
  }
  cnNormalChainRunning.value=true;
  let handoffFallbackNote='';
  try{
    const client=await getCnPlanningWorker();if(sequence!==cnNormalChainSequence)return;
    if(resolvedStartMs==null&&actionDrafts.value.length&&handoffQuery){
      const existingGuide=resolveCnPreferredHandoffGuide(handoffQuery);
      if(!isCnHandoffGuideSettled(existingGuide)){
        try{
          const {options:verifyOptions}=prepareCnPlanningInputSnapshot();
          cnNormalChainJob=client.verifyHandoff(verifyOptions,'普攻连段起手核验',{bossScope:IS_CN_BOSS_RELEASE,query:handoffQuery});
          const verifiedReport=await cnNormalChainJob.promise;
          if(sequence!==cnNormalChainSequence||key!==cnTimelineInputKey.value||scenarioId!==scenarioWorkspace.value.activeScenarioId)return;
          if(Array.isArray(verifiedReport?.handoffGuides)&&verifiedReport.handoffGuides.length){
            mergeCnVerifiedHandoffGuides(key,verifiedReport.handoffGuides);
          }
        }catch(error){
          if(sequence!==cnNormalChainSequence||error?.name==='AbortError')return;
          if(error?.code==='CN_HANDOFF_VERIFICATION_UNAVAILABLE'){
            handoffFallbackNote='（当前版本暂不支持自动衔接核验，起手已按自然停点保守落点）';
          }
        }
      }
      const guides=cnActiveHandoffGuides.value;
      const activePrefixKey=cnActiveHandoffPrefixKey.value;
      const suggestion=resolveCnPlanningAppendSuggestion({
        actions:actionDrafts.value,
        projectedActions:cnPlanningActions.value,
        actorId,
        skillId:resolvedSkillId,
        inputType:1,
        actionKind:'normal-attack',
        report:cnTimelineReportKey.value===key?cnTimelineReport.value:null,
        baseline:cnPlanningExecutionBaseline.value,
        baselinesByCharacter:cnPlanningBaselinesByCharacter.value,
        observationMs:timelineDurationMs.value,
        staticHandoffCatalog:isPublicCnPlanning.value,
        handoffGuides:guides,
        prefixKey:activePrefixKey||undefined,
        handoffQuery,
        sourceSnapshotId:cnPlanning.value.source?.sourceSnapshotId,
      });
      if(suggestion.startMs==null){
        const reason=formatCnHandoffBlockedReason(suggestion.reasons);
        draftStatus.value=reason;
        showCnPlanningActionNotice(reason);
        cancelCnPlanningAppends({preserveStatus:true});
        return;
      }
      if(suggestion.source==='safe'||suggestion.source==='cooldown-aligned'){
        resolvedStartMs=alignCnAppendStartMs(suggestion.startMs,timelineDurationMs.value,CN_PLANNING_INPUT_STEP_MS);
      }
    }
    const activePrefixKey=cnActiveHandoffPrefixKey.value;
    const options=JSON.parse(JSON.stringify({planning:cnPlanning.value,actions:actionDrafts.value,teamSlots:teamSlots.value,observationMs:timelineDurationMs.value,
      ...cnCultivationPlanningOptions(),
      baseline:cnPlanningExecutionBaseline.value,baselinesByCharacter:cnPlanningBaselinesByCharacter.value,initialActorId:cnPlanningSwitchState.value.initialActorId,playerSwitches:cnPlanningSwitchState.value.playerSwitches,
      normalChain:{
        ids,
        characterId,
        skillId:resolvedSkillId,
        ...(resolvedStartMs!=null?{startMs:resolvedStartMs}:(!actionDrafts.value.length?{startMs:0}:{})),
        ...(handoffQuery?{handoffQuery}:{}),
        ...(activePrefixKey?{prefixKey:activePrefixKey}:{}),
      }}));
    cnNormalChainJob=client.start(options,'完整普攻连段',{bossScope:IS_CN_BOSS_RELEASE,resultMode:'normal-chain'});
    const report=await cnNormalChainJob.promise;
    if(sequence!==cnNormalChainSequence||key!==cnTimelineInputKey.value||scenarioId!==scenarioWorkspace.value.activeScenarioId)return;
    const actions=report.normalChainPlan.actions;
    recordWorkbenchHistorySnapshot();actionDrafts.value=[...actionDrafts.value,...actions.map(a=>createWorkbenchActionDraft(a))];
    selectedActionId.value=actions[0].id;selectedActionIds.value=actions.map(a=>a.id);
    clearCnPlanningActionNotice();
    markDraftDirty({preserveCnAppendQueue:true});acceptCnTimelineReport(report,cnTimelineInputKey.value);
    draftStatus.value=`已排入完整普攻连段（${actions.length}段），可整组移动或选择单段调整。${handoffFallbackNote}`;
  }catch(error){if(sequence===cnNormalChainSequence){cancelCnPlanningAppends();const reason=`普攻连段未写入：${error.message}`;draftStatus.value=reason;showCnPlanningActionNotice(reason);}}
  finally{if(sequence===cnNormalChainSequence){cnNormalChainJob=null;cnNormalChainRunning.value=false;flushCnAppendCompletionsIfIdle();}}
}

function previewCnPlanningMove(payload={}) {
  cancelCnQuietCalculation({ terminateActive: cnStaticFirstPlanning.value });
  if(!isCnPlanning.value||cnRecoveredReplay.value||(!cnCompactWorkbench.value&&cnCalculationRunning.value)||cnAppendQueue.value.length||cnNormalChainRunning.value||cnHandoffVerifyRunning.value)return;
  let actions=actionDrafts.value,actionIds=payload.actionIds??[];
  if(payload.kind==='move') {
    const selected=new Set(actionIds);
    if(payload.targetLaneId&&actions.some(a=>selected.has(a.id)&&payload.targetLaneId!==`actor-${a.actorCharacterId}`))return;
    const moved=resolveCnPlanningMovedStarts(actions.filter(a=>selected.has(a.id)),Number(payload.offsetMs));
    if(!moved)return;
    const starts=new Map(moved.map(a=>[a.id,a.startMs]));
    actions=actions.map(a=>starts.has(a.id)?{...a,startMs:starts.get(a.id)}:a);
    if (cnCompactWorkbench.value) {
      if (!cnMovePreview.value?.active) {
        cnGestureEpoch.value += 1;
      }
      cnMovePreview.value = {
        active: true,
        kind: 'move',
        key: `sync-move:${payload.offsetMs}:${actionIds.join(',')}`,
        options: { actions },
        previewActions: actions,
        status: 'ready',
        reportKey: null,
        report: null,
        actionIds,
        issues: [],
      };
      scheduleCnDragLiveProjection({
        kind: 'move',
        movedActionIds: actionIds,
        deltaMs: Number(payload.offsetMs) || 0,
        draftActions: actions,
        observationMs: timelineDurationMs.value,
      });
      return;
    }
  } else if(payload.kind==='insert'&&payload.entry?.type==='switch') {
    const lane=resolveWorkbenchTimelineLaneTarget(payload.laneId);
    if(!canDropCnPlanningEntry(payload.entry,lane,cnPlanningLibraryActorId.value)||cnPlanningActors.value.length<2)return;
    const inserted=createCnPlanningSwitchDraft({id:'cn-drag-switch',catalog:cnPlanningSource.value.catalog,
      actorCharacterId:cnSwitchSourceAt(payload.startMs),targetCharacterId:lane.characterId,startMs:snapCnPlanningInputMs(payload.startMs)});
    actions=[...actions,inserted];actionIds=[inserted.id];
    if (cnStaticFirstPlanning.value) {
      if (!cnMovePreview.value?.active) {
        cnGestureEpoch.value += 1;
      }
      cnMovePreview.value = {
        active: true,
        kind: 'insert',
        key: `sync-insert:switch:${payload.laneId}:${inserted.startMs}`,
        options: { actions },
        previewActions: actions,
        status: 'ready',
        reportKey: null,
        report: null,
        actionIds,
        issues: [],
      };
      scheduleCnDragLiveProjection({
        kind: 'insert',
        movedActionIds: [],
        deltaMs: 0,
        insertedAction: inserted,
        draftActions: actions,
        observationMs: timelineDurationMs.value,
      });
      return;
    }
  } else if(payload.kind==='insert'&&['skill','kiboEvent'].includes(payload.entry?.type)) {
    const lane=resolveWorkbenchTimelineLaneTarget(payload.laneId);
    if(!canDropCnPlanningEntry(payload.entry,lane,cnPlanningLibraryActorId.value))return;
    const inserted=createCnPlanningActionDraft({id:'cn-drag-insert',catalog:cnPlanningSource.value.catalog,
      characterId:cnPlanningActiveHero.value.characterId,skillId:payload.entry.skillId,startMs:snapCnPlanningInputMs(payload.startMs),
      normalInputMode: payload.entry.normalAttackMode === 'single' ? 'tap' : null});
    actions=[...actions,inserted];actionIds=[inserted.id];
    if (cnStaticFirstPlanning.value && payload.entry?.normalAttackMode === 'chain') {
      const limit = cnPlanningNormalChainDefinition.value?.maxInputs ?? 12;
      const previewIds = Array.from({ length: limit }, (_, i) => (i ? `cn-drag-insert-${i + 1}` : 'cn-drag-insert'));
      const snappedStartMs = snapCnPlanningInputMs(payload.startMs);
      const staticPlan = resolveCnStaticNormalChainContext({
        startMs: snappedStartMs,
        skillId: payload.entry.skillId,
        ids: previewIds,
        autoStart: false,
      });
      if (staticPlan?.status === 'ready' && Array.isArray(staticPlan.actions) && staticPlan.actions.length) {
        cnMovePreviewController.clear();
        if (!cnMovePreview.value?.active) {
          cnGestureEpoch.value += 1;
        }
        const plannedActions = [...actionDrafts.value, ...staticPlan.actions];
        cnMovePreview.value = {
          active: true,
          kind: 'insert',
          key: `sync-normal-chain:${payload.entry.skillId}:${staticPlan.startMs ?? snappedStartMs}`,
          options: { actions: plannedActions },
          previewActions: plannedActions,
          status: 'ready',
          reportKey: null,
          report: null,
          actionIds: staticPlan.actions.map(a => a.id),
          issues: [],
          error: '',
          pendingError: '',
        };
        scheduleCnDragLiveProjection({
          kind: 'insert',
          movedActionIds: [],
          deltaMs: 0,
          insertedAction: staticPlan.actions[0],
          draftActions: plannedActions,
          observationMs: timelineDurationMs.value,
        });
        return;
      }
      if (staticPlan?.status === 'blocked') {
        cnMovePreviewController.clear();
        const reason = staticPlan.reason || (
          Number.isFinite(staticPlan.nextReadyMs)
            ? `当前时点不可起手；下个可用时点为 ${(staticPlan.nextReadyMs / 1000).toFixed(2)}s`
            : '当前时点不可插入整段普攻'
        );
        cnMovePreview.value = {
          active: true,
          kind: 'insert',
          key: `sync-normal-chain-blocked:${payload.entry.skillId}:${snappedStartMs}`,
          options: { actions: actionDrafts.value },
          previewActions: actionDrafts.value,
          status: 'blocked',
          reportKey: null,
          report: null,
          actionIds: [],
          issues: [reason],
          error: reason,
          pendingError: '',
        };
        return;
      }
    }
    if (cnStaticFirstPlanning.value && payload.entry?.normalAttackMode !== 'chain') {
      if (!cnMovePreview.value?.active) {
        cnGestureEpoch.value += 1;
      }
      cnMovePreview.value = {
        active: true,
        kind: 'insert',
        key: `sync-insert:${payload.entry.type}:${payload.entry.skillId}:${inserted.startMs}`,
        options: { actions },
        previewActions: actions,
        status: 'ready',
        reportKey: null,
        report: null,
        actionIds,
        issues: [],
      };
      scheduleCnDragLiveProjection({
        kind: 'insert',
        movedActionIds: [],
        deltaMs: 0,
        insertedAction: inserted,
        draftActions: actions,
        observationMs: timelineDurationMs.value,
      });
      return;
    }
  } else return;
  const switchState=inspectCnPlanningSwitchPlan({plan:cnPlanningSwitchPlan.value,planning:cnPlanning.value,actions,teamSlots:teamSlots.value});
  const options=JSON.parse(JSON.stringify({planning:cnPlanning.value,actions,teamSlots:teamSlots.value,observationMs:timelineDurationMs.value,
    ...cnCultivationPlanningOptions(),
    baseline:cnPlanningExecutionBaseline.value,baselinesByCharacter:cnPlanningBaselinesByCharacter.value,initialActorId:switchState.initialActorId,playerSwitches:switchState.playerSwitches}));
  const support=inspectCnWorkbenchPlanning({...options,loadoutCatalog:cnPlanningLoadoutCatalog.value,inputPolicy:'source-windows'});
  const issues=[...switchState.issues,...support.issues,...(IS_CN_BOSS_RELEASE?inspectCnBossReleaseActions(options):[])];
  const previewActions=options.actions;
  const normalChain=payload.kind==='insert'&&payload.entry?.normalAttackMode==='chain';
  if(normalChain){
    options.actions=options.actions.filter(a=>a.id!=='cn-drag-insert');
    if(!cnPlanningNormalChainDefinition.value)return;
    options.normalChain={ids:Array.from({length:cnPlanningNormalChainDefinition.value.maxInputs},(_,i)=>i?`cn-drag-insert-${i+1}`:'cn-drag-insert'),
      characterId:cnPlanningActiveHero.value.characterId,startMs:snapCnPlanningInputMs(payload.startMs)};
    actionIds=options.normalChain.ids;
  }
  const key=JSON.stringify({contextKey:cnHandoffContextKey.value,options});
  cnMovePreviewController.update({key,options,previewActions,issues,actionIds,kind:payload.kind,bossScope:IS_CN_BOSS_RELEASE,resultMode:normalChain?'normal-chain':'timeline'});
}
function clearCnPlanningMovePreview() {
  cnMovePreviewController.clear();
  const keepBridge = Boolean(
    cnDragLiveBridgeFrame.value &&
    cnDragLiveBridgeKey.value &&
    cnDragLiveBridgeKey.value === cnTimelineInputKey.value &&
    cnAutoCalc.value
  );
  clearCnDragLiveProjection({ keepBridge });
  cnMovePreview.value = null;
}
const cnSelectedPlanningAction=computed(()=>isCnPlanning.value?actionDrafts.value.find(a=>a.id===selectedActionId.value):null);
const cnSelectedCapturedReviewId = computed(() => cnRecoveredReview.value &&
  cnPlanningActions.value.find(action => action.id === selectedActionId.value)?.capturedReviewId);
const cnSelectedPlanningLabel = computed(() => {
  if (selectedActionIds.value.length > 1) {
    return `已选 ${selectedActionIds.value.length} 个动作`;
  }
  const selected = cnPlanningActions.value.find(action => action.id === selectedActionId.value);
  if (!selected) return '当前动作';
  if (selected.dodgePreservedContinuation) {
    const shortCode = selected.shortName ? ` · ${selected.shortName}` : '';
    return `${selected.name}${shortCode}（闪避保段续接）`;
  }
  return selected.name ?? '当前动作';
});
const cnSelectedChargingAction=computed(()=>{
  const action=cnSelectedPlanningAction.value;
  const hero=cnPlanningSource.value.heroes?.find(hero=>hero.characterId===action?.actorCharacterId);
  return action?.type==='skill'&&hero?.actions.find(entry=>entry.skillId===action.skillId)?.actionKind==='charged-attack'?action:null;
});
const cnSelectedChargeTierPresets=computed(()=>{
  const action=cnSelectedChargingAction.value;
  if(!action||!isPublicCnPlanning.value||cnRecoveredReplay.value)return [];
  return listCnChargeTierPresets(action.actorCharacterId,action.skillId,cnPlanning.value.source?.sourceSnapshotId);
});
const cnPlanningChargeText=ref('');
watch(()=>[cnSelectedChargingAction.value?.id,cnSelectedChargingAction.value?.chargeDurationMs],([id,duration])=>{
  cnPlanningChargeText.value=id&&duration!=null?String(duration):'';
},{immediate:true});
function setCnPlanningChargeDuration(value, targetActionId = null){
  if(cnAppendQueue.value.length||cnNormalChainRunning.value||cnHandoffVerifyRunning.value)return;
  const candidate = targetActionId
    ? actionDrafts.value.find(action => action.id === targetActionId)
    : cnSelectedChargingAction.value;
  const hero = cnPlanningSource.value.heroes?.find(h => h.characterId === candidate?.actorCharacterId);
  const selected = candidate?.type === 'skill' &&
    hero?.actions.find(entry => entry.skillId === candidate.skillId)?.actionKind === 'charged-attack'
    ? candidate
    : null;
  const number=value===''||value==null?null:Number(value);
  if(!selected||number!=null&&(!Number.isSafeInteger(number)||number<0))return;
  const duration=number==null?null:snapCnPlanningInputMs(number);
  if((selected.chargeDurationMs??null)===duration)return;
  recordWorkbenchHistorySnapshot();
  actionDrafts.value=actionDrafts.value.map(action=>action.id===selected.id?createWorkbenchActionDraft({...action,chargeDurationMs:duration}):action);
  if(cnSelectedChargingAction.value?.id===selected.id){
    cnPlanningChargeText.value=duration==null?'':String(duration);
  }
  markDraftDirty();
}
function handleCnUpdateActionCharge(payload){
  if(!payload?.actionId)return;
  const raw=payload.chargeDurationMs==null?'':String(payload.chargeDurationMs);
  setCnPlanningChargeDuration(raw, payload.actionId);
}
// A worker publication can re-render this field between typing and blur.
// Keep its edit buffer separate so the uncommitted text is not overwritten by
// the previous action time, which would also prevent the native change event.
const cnPlanningStartText=ref('');
const cnTimeEditActions = computed(() => {
  if (!cnSelectedPlanningAction.value) return [];
  if (!cnCompactWorkbench.value || selectedActionIds.value.length < 2) return [cnSelectedPlanningAction.value];
  const ids = new Set(selectedActionIds.value);
  return actionDrafts.value.filter(action => ids.has(action.id));
});
const cnSelectionStartMs = computed(() => cnTimeEditActions.value.length
  ? Math.min(...cnTimeEditActions.value.map(action => action.startMs)) : null);
watch([selectedActionId, cnSelectionStartMs], ([, start]) => {
  cnPlanningStartText.value = start == null ? '' : String(start);
},{immediate:true});
function setCnPlanningActionStart(value) {
  if(cnAppendQueue.value.length||cnNormalChainRunning.value||cnHandoffVerifyRunning.value)return;
  const start = Number(value);
  const previous = cnSelectionStartMs.value;
  if (previous == null) return;
  if (value === '' || !Number.isSafeInteger(start) || start < 0) {
    cnPlanningStartText.value = String(previous);
    return;
  }
  moveCnPlanningActions({actionIds: cnTimeEditActions.value.map(action => action.id), offsetMs: start - previous, exactTime: true});
}
function moveCnPlanningActions({ actionIds = [], offsetMs = 0, targetLaneId = null,exactTime=false } = {}) {
  const selected = new Set(actionIds);
  if (targetLaneId && actionDrafts.value.some(action => selected.has(action.id) && targetLaneId !== `actor-${action.actorCharacterId}`)) return false;
  const starts=resolveCnPlanningMovedStarts(actionDrafts.value.filter(action=>selected.has(action.id)),Number(offsetMs),{exact:exactTime});
  if(!starts)return false;
  const nextStarts=new Map(starts.map(action=>[action.id,action.startMs]));
  if(!actionDrafts.value.some(action=>nextStarts.has(action.id)&&nextStarts.get(action.id)!==action.startMs))return false;
  const preview=cnMovePreview.value;
  const preservedLiveFrame = cnAutoCalc.value ? cnDragLiveFrame.value : null;
  const movedActions = actionDrafts.value.map(action =>
    selected.has(action.id) ? createWorkbenchActionDraft({ ...action, startMs: nextStarts.get(action.id) }) : action
  );
  const reuse=preview?.status==='ready'&&preview.reportKey===preview.key&&
    cnMovePreviewReportContextKey.value===cnHandoffContextKey.value&&
    cnHandoffActionsSignature(preview.options.actions)===cnHandoffActionsSignature(movedActions);
  cnGestureEpoch.value += 1;
  recordWorkbenchHistorySnapshot();
  actionDrafts.value = movedActions;
  if (preservedLiveFrame && cnAutoCalc.value) {
    cnDragLiveBridgeFrame.value = preservedLiveFrame;
    cnDragLiveBridgeKey.value = cnTimelineInputKey.value;
  } else {
    clearCnDragLiveBridge();
  }
  clearCnPlanningActionNotice();
  markDraftDirty();
  if(reuse)acceptCnTimelineReport(preview.report,cnTimelineInputKey.value);
  else if(preview?.report){
    // A fast release may precede the last worker reply. Keep the last live
    // geometry (explicitly stale) instead of flashing back to the grab widths.
    cnTimelineReport.value=preview.report;cnTimelineReportKey.value=`drag:${preview.reportKey}`;
  }
  return true;
}

function getCnCultivationCatalogForSource(sourceSnapshotId) {
  if (sourceSnapshotId === CN_LIVE_35102511_SOURCE_ID) return liveCultivationCatalog;
  if (sourceSnapshotId === publicCultivationCatalog.sourceSnapshotId) return publicCultivationCatalog;
  return null;
}

function resolveCnTalentRunesForRank(cultivationCatalog, characterId, rank) {
  const row = (cultivationCatalog?.tables?.talent_rank ?? []).find(
    item => Number(item.heroId) === Number(characterId) && Number(item.rank) === Number(rank),
  );
  if (!row?.rankBreakthroughItem) return [];
  return String(row.rankBreakthroughItem)
    .split('|')
    .map(token => Number(token.trim()))
    .filter(id => Number.isSafeInteger(id) && id > 0);
}

function setCnPlanningTeamSlot(index, ownerKey) {
  cnTeamSlotNotice.value = '';
  const hero = cnPlanningSource.value.heroes?.find(item => item.ownerKey === ownerKey);
  if (ownerKey && !hero) return false;
  const old = teamSlots.value[index]?.characterId;
  if (hero?.characterId === old || (!old && !hero)) return false;
  if (hero && teamSlots.value.some((slot, slotIndex) => slotIndex !== index && slot.characterId === hero.characterId)) return false;
  if (old != null && actionDrafts.value.some(action =>
    action.actorCharacterId === old || (action.type === 'switch' && action.targetCharacterId === old))) {
    cnTeamSlotNotice.value = '请先移除该角色的动作再更换角色';
    draftStatus.value = cnTeamSlotNotice.value;
    return false;
  }
  const hadAnyHeroBefore = teamSlots.value.some(slot => slot.characterId != null);
  recordWorkbenchHistorySnapshot();
  teamSlots.value = teamSlots.value.map((slot, slotIndex) => slotIndex === index ? { ...slot, characterId: hero?.characterId ?? null } : slot);
  if (hero) {
    const existingPerChar = projectTransport.value.cnPlanningBaselinesByCharacter?.[hero.characterId];
    const cultivationCatalog = getCnCultivationCatalogForSource(cnPlanning.value.source?.sourceSnapshotId);
    if (
      !existingPerChar &&
      isPublicCnPlanning.value &&
      !cnRecoveredReplay.value &&
      !cnPlanningGlobalBaseline.value.capturedOpeningPanel &&
      cultivationCatalog
    ) {
      try {
        const global = cnPlanningGlobalBaseline.value;
        const seededBaseline = buildCnNewHeroDefaultBaseline(cultivationCatalog, hero.characterId, {
          initialEnergy: global.initialEnergy,
          ordinaryCritical: global.ordinaryCritical,
          ordinaryCriticalSeed: global.ordinaryCriticalSeed,
          targetDefense: global.targetDefense,
          targetToughness: global.targetToughness,
          targetShieldValue: global.targetShieldValue,
          targetJointStrikeEnemyId: global.targetJointStrikeEnemyId,
          targetEnemyPreset: global.targetEnemyPreset,
          maxHp: global.maxHp,
          skillTimelineEnabled: global.skillTimelineEnabled,
          npcCombatFrame: global.npcCombatFrame,
        });
        const nextByCharacter = {
          ...(projectTransport.value.cnPlanningBaselinesByCharacter ?? {}),
          [hero.characterId]: seededBaseline,
        };
        const shouldSeedGlobal = !hadAnyHeroBefore || index === 0;
        projectTransport.value = {
          ...projectTransport.value,
          ...(shouldSeedGlobal ? { cnPlanningReferenceBaseline: { ...seededBaseline } } : {}),
          cnPlanningBaselinesByCharacter: nextByCharacter,
        };
      } catch {
        // Hero without cultivation rank data keeps baseline fallback cleanly.
      }
    }
    selectCnPlanningActor(hero.characterId);
  }
  if (!cnPlanningActorSelected.value && ['build', 'pet', 'switch'].includes(cnInspectorMode.value)) closeCnInspector();
  markDraftDirty();
  return true;
}

function reorderCnTeamSlots(fromIndex, toIndex) {
  if (cnRecoveredReplay.value) return false;
  const len = teamSlots.value.length;
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= len ||
    toIndex >= len ||
    fromIndex === toIndex
  ) {
    return false;
  }
  const previousFirstCharId =
    teamSlots.value.find(slot => slot.characterId != null)?.characterId ?? null;
  const prevInitialCharacterId =
    cnPlanningSwitchPlan.value.initialCharacterId ?? cnPlanningActors.value[0]?.characterId ?? null;
  const hasAxisActions = actionDrafts.value.length > 0;
  const previousBaselinesByCharacter = { ...cnPlanningBaselinesByCharacter.value };
  const orderedCharIds = teamSlots.value.map(slot => slot.characterId ?? null);
  const [movedCharId] = orderedCharIds.splice(fromIndex, 1);
  orderedCharIds.splice(toIndex, 0, movedCharId);
  if (orderedCharIds.every((id, idx) => id === (teamSlots.value[idx]?.characterId ?? null))) {
    return false;
  }
  recordWorkbenchHistorySnapshot();
  teamSlots.value = teamSlots.value.map((slot, idx) => ({
    ...slot,
    characterId: orderedCharIds[idx],
  }));
  const nextFirstCharId =
    teamSlots.value.find(slot => slot.characterId != null)?.characterId ?? null;
  const nextTransport = {
    ...projectTransport.value,
    cnPlanningBaselinesByCharacter: {
      ...previousBaselinesByCharacter,
      ...(projectTransport.value.cnPlanningBaselinesByCharacter ?? {}),
    },
  };
  let transportChanged = false;
  if (hasAxisActions) {
    if (prevInitialCharacterId != null) {
      nextTransport.cnPlayerSwitchPlan = normalizeCnPlanningSwitchPlan(
        { ...cnPlanningSwitchPlan.value, initialCharacterId: prevInitialCharacterId },
        { planning: cnPlanning.value, actions: actionDrafts.value, teamSlots: teamSlots.value }
      );
      transportChanged = true;
    }
  } else if (nextFirstCharId !== previousFirstCharId && nextFirstCharId != null) {
    nextTransport.cnPlayerSwitchPlan = normalizeCnPlanningSwitchPlan(
      { ...cnPlanningSwitchPlan.value, initialCharacterId: nextFirstCharId },
      { planning: cnPlanning.value, actions: actionDrafts.value, teamSlots: teamSlots.value }
    );
    transportChanged = true;
  }
  if (nextFirstCharId !== previousFirstCharId && nextFirstCharId != null) {
    const firstBaseline = previousBaselinesByCharacter[nextFirstCharId];
    if (firstBaseline) {
      nextTransport.cnPlanningReferenceBaseline = {
        ...firstBaseline,
        targetDefense: cnPlanningGlobalBaseline.value.targetDefense,
        targetToughness: cnPlanningGlobalBaseline.value.targetToughness,
        targetShieldValue: cnPlanningGlobalBaseline.value.targetShieldValue,
        targetJointStrikeEnemyId: cnPlanningGlobalBaseline.value.targetJointStrikeEnemyId,
        targetEnemyPreset: cnPlanningGlobalBaseline.value.targetEnemyPreset,
        maxHp: cnPlanningGlobalBaseline.value.maxHp,
        skillTimelineEnabled: cnPlanningGlobalBaseline.value.skillTimelineEnabled,
        npcCombatFrame: cnPlanningGlobalBaseline.value.npcCombatFrame,
        ordinaryCritical: cnPlanningGlobalBaseline.value.ordinaryCritical,
        ordinaryCriticalSeed: cnPlanningGlobalBaseline.value.ordinaryCriticalSeed,
      };
      transportChanged = true;
    }
  }
  if (transportChanged) {
    projectTransport.value = nextTransport;
  }
  markDraftDirty();
  if (hasAxisActions && prevInitialCharacterId != null) {
    const openingName =
      cnPlanningSource.value.heroes?.find(
        hero => Number(hero.characterId) === Number(prevInitialCharacterId)
      )?.name ?? String(prevInitialCharacterId);
    draftStatus.value = `已调整队伍轨道顺位；因轴上已有动作，保留原开场前台「${openingName}」（可在切人设置中修改）`;
  }
  return true;
}

function selectCnPlanningActor(characterId) {
  const hero = cnPlanningSource.value.heroes?.find(item => item.characterId === Number(characterId));
  if (!hero || !cnPlanningActors.value.some(actor => actor.characterId === hero.characterId)) return false;
  if (selection.value.characterId === hero.characterId) return true;
  if (actionLibraryEntryPointerState?.kind === 'entry') cancelActionLibraryEntryPointerDrag();
  selection.value = { ...selection.value, characterId: hero.characterId, skillId: hero.actions[0].skillId };
  return true;
}

async function selectCnLaneIdentity({ characterId, openActionLibrary }) {
  if (!selectCnPlanningActor(characterId) || !openActionLibrary || !workbenchLayout.value.leftPanelCollapsed) return;
  const api = await getWorkbenchLayoutApi();
  if (!workbenchLayout.value.leftPanelCollapsed) return;
  workbenchLayout.value = api.toggleWorkbenchLayoutPanel(workbenchLayout.value, 'left');
  await persistWorkbenchLayout();
}

function duplicateCnPlanningActions(actionIds) {
  if (cnAppendQueue.value.length || cnNormalChainRunning.value || cnHandoffVerifyRunning.value) return false;
  const originals = actionDrafts.value.filter(action => actionIds.includes(action.id));
  if (!originals.length || validateCnPlanningActions(cnPlanning.value, originals, teamSlots.value).length) return false;
  const used = new Set(actionDrafts.value.map(action => action.id));
  const offsetMs = snapCnPlanningInputMs(Math.max(...cnPlanningActions.value.map(action => action.startMs + (action.durationMs||CN_PLANNING_INPUT_STEP_MS))) + CN_PLANNING_INPUT_STEP_MS - Math.min(...originals.map(action => action.startMs)));
  const batches=new Map();
  const copies = originals.map(action => {
    const id = createNextActionIdFromUsedIds(used);
    used.add(id);
    let generationBatch=null;
    if(action.generationBatch&&originals.filter(a=>a.generationBatch?.batchId===action.generationBatch.batchId).length>1){
      if(!batches.has(action.generationBatch.batchId))batches.set(action.generationBatch.batchId,{...action.generationBatch,
        batchId:`cn-normal-copy-${id}`,variantCount:originals.filter(a=>a.generationBatch?.batchId===action.generationBatch.batchId).length});
      generationBatch=batches.get(action.generationBatch.batchId);
    }
    return createWorkbenchActionDraft({ ...action, id, startMs: action.startMs + offsetMs,generationBatch });
  });
  recordWorkbenchHistorySnapshot();
  actionDrafts.value = [...actionDrafts.value, ...copies];
  const primaryCopy = copies[originals.findIndex(action => action.id === selectedActionId.value)] ?? copies[0];
  setWorkbenchActionSelection(copies.map(action => action.id), primaryCopy.id);
  syncActionLibraryCharacterIdFromDraft(primaryCopy);
  markDraftDirty();
  return true;
}

function saveDraft() {
  if(cnAppendQueue.value.length||cnNormalChainRunning.value||cnHandoffVerifyRunning.value){cnAppendCompletion.add(saveDraft);draftStatus.value='等待动作追加完成后保存草稿';return;}
  const snapshot = saveWorkbenchDraft(
    getLocalStorage(),
    getWorkbenchDraftState()
  );
  draftStatus.value = snapshot ? '已保存草稿' : '草稿不可用';
}

function switchWorkspaceScenario(scenarioId) {
  const result = switchWorkbenchScenario(
    scenarioWorkspace.value,
    scenarioId,
    createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState())
  );
  return applyWorkspaceScenarioMutation(result, '已切换方案');
}

function addWorkspaceScenario() {
  let emptyDraft = createWorkbenchScenarioDraftSnapshot({
    mechanicsProfileSelection: mechanicsProfileSelection.value,
    actionDrafts: [],
  });
  if(IS_CN_BOSS_RELEASE) {
    emptyDraft = createWorkbenchScenarioDraftSnapshot(
      withPublicBetaDefaultCrit(
        createCnBossReleaseDraft(emptyDraft, IS_CN_PUBLIC_BETA ? 'blank-team' : 'empty', CN_NEW_PLANNING_CATALOG)
      )
    );
  }
  const result = addWorkbenchScenario(
    scenarioWorkspace.value,
    createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState()),
    emptyDraft
  );
  if (!result.changed && result.reason === 'scenario-limit-reached') {
    draftStatus.value = `方案数量已达上限（${MAX_WORKBENCH_SCENARIOS}）`;
    return false;
  }
  return applyWorkspaceScenarioMutation(result, '已新建方案');
}

function duplicateWorkspaceScenario(scenarioId) {
  const result = duplicateWorkbenchScenario(
    scenarioWorkspace.value,
    scenarioId,
    createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState())
  );
  if (!result.changed && result.reason === 'scenario-limit-reached') {
    draftStatus.value = `方案数量已达上限（${MAX_WORKBENCH_SCENARIOS}）`;
    return false;
  }
  return applyWorkspaceScenarioMutation(result, '已复制方案');
}

function createInheritedScenarioFromBoundary(boundaryId) {
  const currentDraft = createWorkbenchScenarioDraftSnapshot(
    getCurrentWorkbenchScenarioState()
  );
  const sourceScenario = activeWorkbenchScenario.value;
  const projection = projectCycleBoundaryInheritance({
    draft: currentDraft,
    scenario: scenario.value,
    runtimeOutputs: runtimeOutputs.value,
    boundaryId,
    sourceScenarioId: sourceScenario?.id ?? '',
    sourceScenarioName: sourceScenario?.name ?? '',
  });
  if (
    projection.status === 'cycle-boundary-inheritance-no-downstream-actions'
  ) {
    draftStatus.value = '该边界之后没有可继承动作';
    return false;
  }
  if (!projection.applied || !projection.draft) {
    draftStatus.value = '循环边界继承不可用';
    return false;
  }

  const scenarioName = `${sourceScenario?.name ?? '方案'} 继承 ${formatFrameTime(
    projection.boundary.timeMs
  )}`;
  const result = addWorkbenchScenarioFromDraft(
    scenarioWorkspace.value,
    currentDraft,
    createWorkbenchScenarioDraftSnapshot(projection.draft),
    scenarioName
  );
  if (!result.changed && result.reason === 'scenario-limit-reached') {
    draftStatus.value = `方案数量已达上限（${MAX_WORKBENCH_SCENARIOS}）`;
    return false;
  }
  return applyWorkspaceScenarioMutation(result, '已从循环边界创建继承方案');
}

function renameWorkspaceScenario({ scenarioId, name } = {}) {
  const synchronizedWorkspace = synchronizeActiveWorkbenchScenario(
    scenarioWorkspace.value,
    createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState())
  );
  const result = renameWorkbenchScenario(
    synchronizedWorkspace,
    scenarioId,
    name
  );
  if (!result.changed) {
    return false;
  }
  scenarioWorkspace.value = result.workspace;
  persistWorkspaceScenarioState(`已重命名方案：${result.scenario.name}`);
  return true;
}

function deleteWorkspaceScenario(scenarioId) {
  const scenario = scenarioWorkspace.value.scenarios.find(
    item => item.id === scenarioId
  );
  if (!scenario || scenarioWorkspace.value.scenarios.length <= 1) {
    return false;
  }
  if (
    typeof globalThis.confirm === 'function' &&
    !globalThis.confirm(`确定删除方案“${scenario.name}”吗？`)
  ) {
    return false;
  }
  const result = deleteWorkbenchScenario(
    scenarioWorkspace.value,
    scenarioId,
    createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState())
  );
  return applyWorkspaceScenarioMutation(result, '已删除方案');
}

function applyWorkspaceScenarioMutation(result, statusText) {
  if (!result?.changed || !result.scenario?.draft) {
    return false;
  }
  scenarioWorkspace.value = result.workspace;
  applyWorkbenchScenarioDraftState(result.scenario.draft);
  projectShareUrl.value = '';
  clearWorkbenchProjectTransientState();
  requestCnInitialFullCalculationIfNeeded();
  undoHistoryStack.value = [];
  redoHistoryStack.value = [];
  reconcileWorkspaceScenarioComparisonBaseline();
  persistWorkspaceScenarioState(`${statusText}：${result.scenario.name}`);
  if (result.scenario.draft.runtimeSampleCaptures?.length) {
    void ensureRuntimeDiagnosticsLoaded();
  }
  return true;
}

function persistWorkspaceScenarioState(statusText) {
  const snapshot = saveWorkbenchDraft(
    getLocalStorage(),
    getWorkbenchDraftState()
  );
  draftStatus.value = snapshot ? statusText : `${statusText}（未持久化）`;
}

function reconcileWorkspaceScenarioComparisonBaseline() {
  if (comparisonBaselineSource.value?.kind !== 'workspace-scenario') {
    return;
  }
  const baselineScenario = scenarioWorkspace.value.scenarios.find(
    scenario => scenario.id === comparisonBaselineSource.value.id
  );
  if (
    !baselineScenario ||
    baselineScenario.id === scenarioWorkspace.value.activeScenarioId
  ) {
    comparisonBaselineDraft.value = null;
    comparisonBaselineSource.value = null;
  }
}

function openWorkbenchPresetLibrary() {
  refreshWorkbenchPresetLibrary();
  presetDialogVisible.value = true;
}

function closeWorkbenchPresetLibrary() {
  presetDialogVisible.value = false;
  clearWorkbenchHashQueryParam(WORKBENCH_PRESET_LIBRARY_PARAM);
}

function openWorkbenchPresetLibraryFromUrl() {
  if (getWorkbenchHashQueryParam(WORKBENCH_PRESET_LIBRARY_PARAM) !== '1') {
    return false;
  }
  openWorkbenchPresetLibrary();
  return true;
}

function refreshWorkbenchPresetLibrary() {
  const library = loadWorkbenchPresetLibrary(getLocalStorage());
  workbenchPresets.value = library.presets;
  return library;
}

function refreshWorkbenchTimelineFragmentLibrary() {
  const library = loadWorkbenchTimelineFragmentLibrary(getLocalStorage());
  workbenchTimelineFragments.value = library.fragments;
  return library;
}

function saveSelectedActionsAsTimelineFragment(metadata = {}) {
  const fragment = createWorkbenchTimelineFragment({
    actions: actionDrafts.value,
    selectedActionIds: selectedActionIds.value,
    actionRelations: actionRelations.value,
    teamSlots: teamSlots.value,
    actorConfigs: actorConfigs.value,
    metadata,
  });
  if (!fragment) {
    draftStatus.value = '请先选择可编排动作';
    return null;
  }
  const library = addWorkbenchTimelineFragment(getLocalStorage(), fragment);
  if (!library) {
    draftStatus.value = '片段存储不可用';
    return null;
  }
  workbenchTimelineFragments.value = library.fragments;
  draftStatus.value = `已保存片段：${fragment.name}`;
  return fragment;
}

function duplicateTimelineFragment(fragmentId) {
  const library = duplicateWorkbenchTimelineFragment(
    getLocalStorage(),
    fragmentId
  );
  if (!library) {
    draftStatus.value = '片段复制失败';
    return false;
  }
  workbenchTimelineFragments.value = library.fragments;
  draftStatus.value = '已复制片段';
  return true;
}

function deleteTimelineFragment(fragmentId) {
  const library = deleteWorkbenchTimelineFragment(
    getLocalStorage(),
    fragmentId
  );
  workbenchTimelineFragments.value = library.fragments;
  draftStatus.value = '已删除片段';
  return true;
}

function exportTimelineFragmentLibrary() {
  if (typeof Blob === 'undefined' || !workbenchTimelineFragments.value.length) {
    draftStatus.value = '没有可导出的片段';
    return false;
  }
  const exportedAt = new Date().toISOString();
  const blob = new Blob(
    [
      serializeWorkbenchTimelineFragmentLibrary(
        workbenchTimelineFragments.value,
        exportedAt
      ),
    ],
    { type: 'application/json' }
  );
  downloadWorkbenchBlob(
    blob,
    `promilia-timeline-fragments-${exportedAt.slice(0, 10)}.json`
  );
  draftStatus.value = '已导出片段库';
  return true;
}

async function importTimelineFragmentLibrary(file) {
  try {
    const rawLibrary = typeof file === 'string' ? file : await file?.text?.();
    const library = importWorkbenchTimelineFragmentLibrary(
      getLocalStorage(),
      rawLibrary
    );
    if (!library) {
      draftStatus.value = '片段库文件无效';
      return false;
    }
    workbenchTimelineFragments.value = library.fragments;
    draftStatus.value = `已导入 ${library.summary.fragmentCount} 个片段`;
    return true;
  } catch {
    draftStatus.value = '片段库导入失败';
    return false;
  }
}

function saveCurrentWorkbenchPreset(metadata) {
  const preset = createWorkbenchPresetSnapshot(getWorkbenchDraftState(), {
    ...metadata,
    projectName: project.value.name,
    summary: currentWorkbenchPresetSummary.value,
  });
  const library = addWorkbenchPreset(getLocalStorage(), preset);
  if (!library) {
    draftStatus.value = '预设存储不可用';
    return;
  }
  workbenchPresets.value = library.presets;
  draftStatus.value = `已保存预设：${preset.name}`;
}

function loadWorkbenchPreset(presetId) {
  const preset = workbenchPresets.value.find(item => item.id === presetId);
  const draft = createWorkbenchDraftFromPreset(preset);
  if (!preset || !draft) {
    draftStatus.value = '预设版本不兼容';
    return;
  }
  applyImportedProjectDraft(draft, `已加载预设：${preset.name}`);
  closeWorkbenchPresetLibrary();
}

function duplicateWorkbenchPresetEntry(presetId) {
  const sourcePreset = workbenchPresets.value.find(
    item => item.id === presetId
  );
  const library = duplicateWorkbenchPreset(getLocalStorage(), presetId);
  if (!library) {
    draftStatus.value = '预设复制失败';
    return;
  }
  workbenchPresets.value = library.presets;
  draftStatus.value = sourcePreset
    ? `已复制预设：${sourcePreset.name} 副本`
    : '已复制预设';
}

function deleteWorkbenchPresetEntry(presetId) {
  const preset = workbenchPresets.value.find(item => item.id === presetId);
  const library = deleteWorkbenchPreset(getLocalStorage(), presetId);
  if (!library) {
    draftStatus.value = '预设删除失败';
    return;
  }
  workbenchPresets.value = library.presets;
  draftStatus.value = preset ? `已删除预设：${preset.name}` : '预设不存在';
}

function openScenarioComparison() {
  refreshWorkbenchPresetLibrary();
  comparisonDialogVisible.value = true;
}

function closeScenarioComparison() {
  comparisonDialogVisible.value = false;
}

function selectScenarioComparisonWindow(windowId) {
  const window = scenarioComparison.value.windows.find(
    item => item.windowId === windowId && item.comparable
  );
  if (!window) {
    return false;
  }
  comparisonWindowId.value = window.windowId;
  return true;
}

function selectScenarioComparisonWorkspaceScenario(scenarioId) {
  const synchronizedWorkspace = synchronizeActiveWorkbenchScenario(
    scenarioWorkspace.value,
    createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState())
  );
  const workspaceScenario = synchronizedWorkspace.scenarios.find(
    scenario =>
      scenario.id === scenarioId &&
      scenario.id !== synchronizedWorkspace.activeScenarioId
  );
  if (!workspaceScenario) {
    draftStatus.value = '工作区对比方案不存在';
    return false;
  }
  return setScenarioComparisonBaseline(workspaceScenario.draft, {
    kind: 'workspace-scenario',
    id: workspaceScenario.id,
    label: workspaceScenario.name,
  });
}

function selectScenarioComparisonPreset(presetId) {
  const preset = workbenchPresets.value.find(item => item.id === presetId);
  const draft = createWorkbenchDraftFromPreset(preset);
  if (!preset || !draft) {
    draftStatus.value = '对比预设版本不兼容';
    return false;
  }
  return setScenarioComparisonBaseline(draft, {
    kind: 'preset',
    id: preset.id,
    label: preset.name,
  });
}

function captureCurrentScenarioComparisonBaseline() {
  return setScenarioComparisonBaseline(
    createWorkbenchDraftSnapshot(getWorkbenchDraftState()),
    {
      kind: 'snapshot',
      id: `snapshot-${Date.now()}`,
      label: `${project.value.name}（当前快照）`,
    }
  );
}

async function importScenarioComparisonBaseline(file) {
  try {
    const receiver = await import('../domain/workbenchProjectFileReceiver');
    const result = await receiver.receiveWorkbenchProjectFile(file, {
      allowRuntimeCapture: false,
    });
    if (result.kind !== 'project') {
      draftStatus.value = '对比基准项目无效';
      return false;
    }
    return setScenarioComparisonBaseline(result.draft, {
      kind: 'import',
      id: file.name,
      label: file.name,
    });
  } catch {
    draftStatus.value = '对比基准导入失败';
    return false;
  }
}

function setScenarioComparisonBaseline(draft, source) {
  if (!draft) {
    return false;
  }
  const compatibility = createWorkbenchProfileCompatibilityReport(draft);
  if (!compatibility.importAllowed) {
    draftStatus.value = '对比项目机制配置不兼容';
    return false;
  }
  const gameDataCompatibility = getWorkbenchGameDataCompatibilityReport(draft);
  if (!gameDataCompatibility.importAllowed) {
    draftStatus.value = '对比项目游戏数据不兼容';
    return false;
  }
  comparisonBaselineDraft.value = createWorkbenchDraftSnapshot(
    draft,
    draft.savedAt ?? null
  );
  comparisonBaselineSource.value = { ...source };
  comparisonWindowId.value = 'full-axis';
  if (draft.runtimeSampleCaptures?.length) {
    void ensureRuntimeDiagnosticsLoaded();
  }
  return true;
}

function locateScenarioComparisonAction(request) {
  const payload =
    request && typeof request === 'object'
      ? request
      : { role: 'current', actionId: request };
  return payload.role === 'baseline'
    ? locateScenarioComparisonBaselineAction(payload)
    : focusScenarioComparisonAction(payload, {
        focusSource: 'scenario-comparison',
        changeSummary: '从方案差异返回当前动作修改',
      });
}

function locateScenarioComparisonBaselineAction(payload) {
  const baselineDraft = comparisonBaselineDraft.value;
  const baselineSource = comparisonBaselineSource.value;
  if (!baselineDraft || !baselineSource) {
    return false;
  }
  closeScenarioComparison();
  let activated = false;
  if (baselineSource.kind === 'workspace-scenario') {
    activated = switchWorkspaceScenario(baselineSource.id);
  } else {
    const result = addWorkbenchScenarioFromDraft(
      scenarioWorkspace.value,
      createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState()),
      createWorkbenchScenarioDraftSnapshot(baselineDraft),
      `基准：${baselineSource.label ?? '方案'}`
    );
    if (!result.changed && result.reason === 'scenario-limit-reached') {
      draftStatus.value = `方案数量已达上限（${MAX_WORKBENCH_SCENARIOS}）`;
      return false;
    }
    activated = applyWorkspaceScenarioMutation(result, '已打开对比基准');
    comparisonBaselineDraft.value = null;
    comparisonBaselineSource.value = null;
  }
  if (!activated) {
    return false;
  }
  return focusScenarioComparisonAction(payload, {
    focusSource: 'scenario-comparison-baseline',
    changeSummary: '已切换到基准方案并定位贡献动作',
  });
}

function focusScenarioComparisonAction(
  { actionId, statePointId = '', frameIndex = null } = {},
  { focusSource, changeSummary, label = '方案对比' }
) {
  if (!findActionDraftById(actionId)) {
    return false;
  }
  closeScenarioComparison();
  selectAction(actionId, { syncRuntimeResult: false });
  if (statePointId) {
    selectStateCurvePoint(statePointId);
  }
  if (
    frameIndex != null &&
    frameIndex !== '' &&
    Number.isFinite(Number(frameIndex))
  ) {
    selectTimelineFrame({
      frameIndex: Number(frameIndex),
      statePointId,
      source: focusSource,
    });
  }
  actionEditFocus.value = {
    ...createEmptyWorkbenchActionEditFocus(actionEditFocus.value.sequence + 1),
    actionId,
    fieldKey: 'startMs',
    label,
    changeSummary,
    editOrigin: focusSource,
    focusSource,
  };
  sideInspectorActivePanel.value = 'properties';
  dismissedSideInspectorKey.value = '';
  void nextTick().then(() => {
    scrollActionEditFocusIntoView();
  });
  return true;
}

function createWorkbenchProjectFromDraft(draft) {
  const compatibility = createWorkbenchProfileCompatibilityReport(draft);
  const gameDataCompatibility = getWorkbenchGameDataCompatibilityReport(draft);
  return createWorkbenchProject(draft.selection, {
    durationMs: draft.durationMs,
    teamSlots: draft.teamSlots,
    actorConfigs: draft.actorConfigs,
    enemyConfig: draft.enemyConfig,
    ...resolveWorkbenchMachineAxisConfigurationProjection({
      configurationLibrary:
        draft.configurationLibrary ?? configurationLibrary.value,
      configurationSelection: draft.configurationSelection,
      projectTransport: draft.projectTransport,
    }),
    gameDataBinding: draft.gameDataBinding ?? gameDataBinding.value,
    gameDataCompatibilityReport: gameDataCompatibility,
    mechanicsProfileSelection: draft.mechanicsProfileSelection,
    mechanicsProfileCompatibilityReport: compatibility,
    actions: draft.actionDrafts,
    actionRelations: draft.actionRelations,
    cycleBoundaries: draft.cycleBoundaries,
    initialRuntimeState: draft.initialRuntimeState,
    combatScenario: draft.combatScenario,
    projectIdentity: draft.projectIdentity,
    projectTransport: draft.projectTransport,
    runtimeSampleCaptures: draft.runtimeSampleCaptures,
  });
}

function createCurrentWorkbenchProjectForActions(
  actions,
  relations = actionRelations.value
) {
  return createWorkbenchProject(selection.value, {
    durationMs: timelineDurationMs.value,
    teamSlots: teamSlots.value,
    actorConfigs: actorConfigs.value,
    enemyConfig: enemyConfig.value,
    ...resolveWorkbenchMachineAxisConfigurationProjection({
      configurationLibrary: configurationLibrary.value,
      configurationSelection: configurationSelection.value,
      projectTransport: projectTransport.value,
    }),
    gameDataBinding: gameDataBinding.value,
    gameDataCompatibilityReport: gameDataCompatibilityReport.value,
    mechanicsProfileSelection: mechanicsProfileSelection.value,
    mechanicsProfileCompatibilityReport:
      mechanicsProfileCompatibilityReport.value,
    actions,
    actionRelations: relations,
    cycleBoundaries: cycleBoundaries.value,
    initialRuntimeState: initialRuntimeState.value,
    combatScenario: combatScenario.value,
    projectIdentity: projectIdentity.value,
    projectTransport: projectTransport.value,
    runtimeSampleCaptures: runtimeSampleCaptures.value,
  });
}

function createActionPlacementProposal({
  requestedActions,
  currentActions = actionDrafts.value,
  relations = actionRelations.value,
  requestedLaneId = '',
  preflightIssues = [],
} = {}) {
  return createWorkbenchActionPlacementProposal({
    currentActions,
    requestedActions,
    actionRelations: relations,
    timelineDurationMs: project.value.time.durationMs,
    requestedLaneId,
    preflightIssues,
    evaluateCandidate: (candidateActions, context) =>
      evaluateActionPlacementCandidate(candidateActions, relations, context),
  });
}

function evaluateActionPlacementCandidate(
  candidateActions,
  relations,
  { requestedActionIds = [] } = {}
) {
  recordWorkbenchPerformanceOperation('placementCandidateEvaluation');
  const candidateProject = createCurrentWorkbenchProjectForActions(
    candidateActions,
    relations
  );
  const candidateScenario = WORKBENCH_HEADLESS_COMBAT_CORE.compile({
    schemaVersion: 1,
    project: candidateProject,
  }).scenario;
  const actionVariantRuntime = createVerifiedActionVariantRuntime({
    scenario: candidateScenario,
    actionExecutionPlan: null,
  });
  const effectiveActionTimeline = projectScenarioEffectiveActionTimeline({
    scenario: candidateScenario,
    actionResolutionById: actionVariantRuntime.actionResolutionById,
    actionSelectionById: actionVariantRuntime.selectionByActionId,
  });
  const effectiveScenario = effectiveActionTimeline.scenario;
  const actionRuleDiagnostics = createActionRuleDiagnostics({
    scenario: effectiveScenario,
  });
  const actionExecutionPlan = createActionExecutionPlan({
    scenario: effectiveScenario,
    actionRuleDiagnostics,
  });
  const controlledActorTimeline = createControlledActorTimeline({
    scenario: effectiveScenario,
    actionExecutionPlan,
  });
  return {
    sourceKind: 'workbench-compiled-action-placement-evaluation',
    actionRuleDiagnostics,
    unresolved: createControlledActorPlacementAdvisories({
      scenario: effectiveScenario,
      controlledActorTimeline,
      requestedActionIds,
    }),
    ruleSources: [
      actionRuleDiagnostics.sourceKind,
      controlledActorTimeline.sourceKind,
    ],
  };
}

function createControlledActorPlacementAdvisories({
  scenario,
  controlledActorTimeline,
  requestedActionIds,
}) {
  const requestedActionIdSet = new Set(requestedActionIds);
  return (scenario.actions ?? [])
    .filter(
      action =>
        requestedActionIdSet.has(action.id) &&
        action.type === ACTION_TYPES.SKILL &&
        action.actorId
    )
    .map(action => {
      const controlledActor = resolveControlledActorAt(
        controlledActorTimeline,
        action.startMs
      );
      if (!controlledActor || controlledActor.actorId === action.actorId) {
        return null;
      }
      return {
        schemaVersion: 1,
        id: 'controlled-actor-placement-unresolved|' + action.id,
        code: 'controlled-actor-placement-unresolved',
        status: ACTION_RULE_STATUSES.UNRESOLVED,
        severity: 'warning',
        actionId: action.id,
        actionIds: [action.id],
        actorId: action.actorId,
        timeMs: action.startMs,
        message:
          action.name +
          ' 位于其他角色的前台区间；离场可用规则尚未确认，因此仅提示',
        source: {
          sourceKind: controlledActorTimeline.sourceKind,
          sourceStatus: 'tracking-only',
        },
        appliedToSimulationResults: false,
      };
    })
    .filter(Boolean);
}

function getWorkbenchDraftState() {
  const activeDraft = createWorkbenchScenarioDraftSnapshot(
    getCurrentWorkbenchScenarioState()
  );
  return {
    ...activeDraft,
    gameDataBinding: gameDataBinding.value,
    configurationLibrary: configurationLibrary.value,
    scenarioWorkspace: synchronizeActiveWorkbenchScenario(
      scenarioWorkspace.value,
      activeDraft
    ),
  };
}

function getCurrentWorkbenchScenarioState() {
  return {
    durationMs: timelineDurationMs.value,
    selection: selection.value,
    teamSlots: teamSlots.value,
    actorConfigs: actorConfigs.value,
    enemyConfig: enemyConfig.value,
    configurationSelection: configurationSelection.value,
    mechanicsProfileSelection: mechanicsProfileSelection.value,
    segmentSplitOptions: segmentSplitOptions.value,
    cnPlanning: cnPlanning.value,
    actionDrafts: actionDrafts.value,
    actionRelations: actionRelations.value,
    cycleBoundaries: cycleBoundaries.value,
    initialRuntimeState: initialRuntimeState.value,
    combatScenario: combatScenario.value,
    projectIdentity: projectIdentity.value,
    projectTransport: projectTransport.value,
    runtimeSampleCaptures: runtimeSampleCaptures.value,
    selectedActionId: selectedActionId.value,
  };
}

function exportProjectFile() {
  if(cnAppendQueue.value.length||cnNormalChainRunning.value||cnHandoffVerifyRunning.value){cnAppendCompletion.add(exportProjectFile);draftStatus.value='等待动作追加完成后导出项目';return;}
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    draftStatus.value = '导出不可用';
    return;
  }

  const snapshot = createWorkbenchProjectFileSnapshot(getWorkbenchDraftState());
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: 'application/json',
  });
  downloadWorkbenchBlob(blob, createWorkbenchProjectFileName(snapshot));
  draftStatus.value = '已导出项目';
}

function exportContributionAnalysisReport(windowId = 'full-axis') {
  try {
    const report = createWorkbenchContributionAnalysisReport({
      project: project.value,
      source: {
        label: activeWorkbenchScenario.value?.name ?? '当前方案',
        sourceKind: 'workspace-scenario',
        sourceId: scenarioWorkspace.value.activeScenarioId,
        draft: createWorkbenchScenarioDraftSnapshot(
          getCurrentWorkbenchScenarioState()
        ),
      },
      contributionProjection: cycleSectionProjection.value,
      runtimeOutputs: runtimeOutputs.value,
      windowId,
    });
    openWorkbenchAnalysisReport(report, '已生成贡献分析报告');
  } catch {
    draftStatus.value = '贡献分析报告导出失败';
  }
}

function exportScenarioComparisonAnalysisReport() {
  try {
    const comparison = scenarioComparison.value;
    const report = createWorkbenchScenarioComparisonAnalysisReport({
      project: project.value,
      comparison,
      currentSource: {
        label: comparison.current.label,
        sourceKind: comparison.current.sourceKind,
        sourceId: comparison.current.sourceId,
        projectId: comparison.current.projectId,
        projectName: comparison.current.projectName,
        draft: createWorkbenchScenarioDraftSnapshot(
          getCurrentWorkbenchScenarioState()
        ),
      },
      baselineSource: {
        label: comparison.baseline?.label,
        sourceKind: comparison.baseline?.sourceKind,
        sourceId: comparison.baseline?.sourceId,
        projectId: comparison.baseline?.projectId,
        projectName: comparison.baseline?.projectName,
        draft: comparisonBaselineDraft.value,
      },
      currentRuntimeOutputs: runtimeOutputs.value,
      baselineRuntimeOutputs:
        comparisonBaselineSimulationResult.value?.runtimeOutputs,
    });
    closeScenarioComparison();
    openWorkbenchAnalysisReport(report, '已生成方案对比分析报告');
  } catch {
    draftStatus.value = '方案对比分析报告导出失败';
  }
}

function openWorkbenchAnalysisReport(report, statusText) {
  const validated = validateWorkbenchAnalysisReport(report);
  if (!validated) {
    throw new Error('Analysis report validation failed');
  }
  importedAnalysisReport.value = validated.report;
  importedAnalysisReportValidation.value = validated.validation;
  analysisReportReproducibilityAudit.value =
    auditWorkbenchAnalysisReportReproducibility(validated.report);
  analysisReportDialogVisible.value = true;
  draftStatus.value = statusText;
}

function exportImportedAnalysisReportJson() {
  const report = importedAnalysisReport.value;
  if (!report) {
    draftStatus.value = '分析报告不可用';
    return false;
  }
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    draftStatus.value = '分析报告导出不可用';
    return false;
  }
  const blob = new Blob([JSON.stringify(report, null, 2)], {
    type: 'application/json',
  });
  downloadWorkbenchBlob(blob, createWorkbenchAnalysisReportFileName(report));
  draftStatus.value = '已导出分析报告 JSON';
  return true;
}

async function exportImportedAnalysisReportPng() {
  if (
    analysisReportPngExporting.value ||
    !importedAnalysisReport.value ||
    typeof document === 'undefined' ||
    typeof Blob === 'undefined'
  ) {
    if (!analysisReportPngExporting.value) {
      draftStatus.value = '分析报告 PNG 导出不可用';
    }
    return false;
  }
  analysisReportPngExporting.value = true;
  draftStatus.value = '正在生成分析报告 PNG';
  try {
    await nextTick();
    await document.fonts?.ready;
    const surface = analysisReportDialog.value?.getExportSurface?.();
    if (!surface) {
      throw new Error('Analysis report export surface is unavailable');
    }
    const { snapdom } = await import('@zumer/snapdom');
    const capture = await snapdom(surface, { scale: 1 });
    const captureBlob = await capture.toBlob({ type: 'png', dpr: 1 });
    const metadata = createWorkbenchAnalysisReportPngMetadata(
      importedAnalysisReport.value
    );
    const pngBlob = await embedWorkbenchAnalysisReportInPng(
      captureBlob,
      metadata
    );
    downloadWorkbenchBlob(
      pngBlob,
      createWorkbenchAnalysisReportPngFileName(metadata)
    );
    draftStatus.value = '已导出分析报告 PNG';
    return true;
  } catch {
    draftStatus.value = '分析报告 PNG 导出失败';
    return false;
  } finally {
    analysisReportPngExporting.value = false;
  }
}

async function exportProjectPng() {
  if (isCnPlanning.value && cnFormalEntryLocked.value) {
    draftStatus.value = cnDragLiveActive.value || cnMovePreview.value?.active || actionLibraryTimelineEntryDrag.value?.active
      ? '拖动实时预览中，松手后再导出正式 PNG'
      : cnActiveEditOverlay.value
        ? '当前存在待修正动作（部分结算），修正全部冲突后可导出正式 PNG'
        : '当前为待重算的部分结算参照，请先点击「立即计算」完成核验后再导出正式 PNG';
    if (cnActiveEditOverlay.value) focusCnEditDiagnostic();
    return false;
  }
  if (
    pngExporting.value ||
    typeof document === 'undefined' ||
    typeof Blob === 'undefined'
  ) {
    if (!pngExporting.value) {
      draftStatus.value = '导出不可用';
    }
    return false;
  }

  const requiresCnFormalCheck = Boolean(
    isCnPlanning.value &&
    !cnRecoveredReplay.value &&
    actionDrafts.value.length > 0
  );
  const inputKeyAtStart = cnTimelineInputKey.value;
  const scenarioIdAtStart = scenarioWorkspace.value.activeScenarioId;
  const epochAtStart = cnGestureEpoch.value;

  pngExporting.value = true;
  try {
    if (requiresCnFormalCheck && !cnFullResultReport.value) {
      draftStatus.value = '正在执行正式核验以导出 PNG…';
      const upgraded = await runCnPlanningCalculation({
        openReport: false,
        quiet: false,
        policy: 'strict',
        resultMode: 'full',
        verifyCanonicalHashes: true,
      });
      if (
        !upgraded ||
        inputKeyAtStart !== cnTimelineInputKey.value ||
        scenarioIdAtStart !== scenarioWorkspace.value.activeScenarioId ||
        epochAtStart !== cnGestureEpoch.value ||
        cnFormalEntryLocked.value ||
        !cnFullResultReport.value
      ) {
        if (upgraded) {
          draftStatus.value = '轴或场景已变更，已取消旧结果 PNG 导出';
        }
        return false;
      }
    }
    pngExportedAt.value = new Date().toISOString();
    draftStatus.value = '正在导出 PNG';
    await nextTick();
    await document.fonts?.ready;
    if (
      requiresCnFormalCheck &&
      (
        inputKeyAtStart !== cnTimelineInputKey.value ||
        scenarioIdAtStart !== scenarioWorkspace.value.activeScenarioId ||
        epochAtStart !== cnGestureEpoch.value ||
        cnFormalEntryLocked.value ||
        !cnFullResultReport.value
      )
    ) {
      draftStatus.value = '轴或场景已变更，已取消旧结果 PNG 导出';
      return false;
    }
    const surface = pngExportSurface.value;
    if (!surface) {
      throw new Error('PNG export surface is unavailable');
    }
    if (isCnPlanning.value) {
      const viewport = surface.querySelector('[data-testid="workbench-timeline-viewport"]');
      const overflow = viewport ? Math.max(0, viewport.scrollWidth - viewport.clientWidth) : 0;
      if (overflow > 0) {
        surface.style.width = `${Math.ceil(surface.getBoundingClientRect().width + overflow)}px`;
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    }
    const { snapdom } = await import('@zumer/snapdom');
    const capture = await snapdom(surface, {
      scale: 1,
      width: Math.max(1200, Math.ceil(surface.scrollWidth)),
      height: Math.max(600, Math.ceil(surface.scrollHeight)),
    });
    const captureBlob = await capture.toBlob({ type: 'png', dpr: 1 });
    if (
      requiresCnFormalCheck &&
      (
        inputKeyAtStart !== cnTimelineInputKey.value ||
        scenarioIdAtStart !== scenarioWorkspace.value.activeScenarioId ||
        epochAtStart !== cnGestureEpoch.value ||
        cnFormalEntryLocked.value ||
        !cnFullResultReport.value
      )
    ) {
      draftStatus.value = '轴或场景已变更，已取消旧结果 PNG 导出';
      return false;
    }
    const metadata = createWorkbenchProjectPngMetadata(
      getWorkbenchDraftState(),
      pngExportedAt.value
    );
    const pngBlob = await embedWorkbenchProjectInPng(captureBlob, metadata);
    downloadWorkbenchBlob(pngBlob, createWorkbenchProjectPngFileName(metadata));
    draftStatus.value = '已导出 PNG 项目';
    return true;
  } catch (error) {
    draftStatus.value = `PNG 导出失败：${error?.message ?? '无法生成图片'}`;
    return false;
  } finally {
    pngExporting.value = false;
  }
}

function downloadWorkbenchBlob(blob, fileName) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

async function copyProjectShareLink() {
  try {
    const shareCode = createWorkbenchProjectShareCode(getWorkbenchDraftState());
    const shareUrl = createWorkbenchProjectShareLink(shareCode);
    projectShareUrl.value = shareUrl;
    try {
      await globalThis.navigator?.clipboard?.writeText?.(shareUrl);
    } catch {
      // The URL is still available on the button for manual copy and tests.
    }
    draftStatus.value = '已生成分享链接';
  } catch {
    draftStatus.value = '分享链接不可用';
  }
}

function createWorkbenchProjectShareLink(shareCode) {
  if (typeof window === 'undefined') {
    return '';
  }

  const url = new URL(window.location.href);
  const query = new URLSearchParams({
    [WORKBENCH_PROJECT_SHARE_PARAM]: shareCode,
  });
  url.hash = `#/workbench?${query.toString()}`;
  return url.toString();
}

function applySharedProjectFromUrl() {
  const shareCode = getWorkbenchProjectShareCodeFromUrl();
  if (!shareCode) {
    return false;
  }

  const draft = parseWorkbenchProjectShareCode(shareCode);
  if (!draft) {
    draftStatus.value = '分享项目无效';
    return false;
  }

  if (!applyImportedProjectDraft(draft, '已导入分享项目')) {
    clearWorkbenchProjectShareCodeFromUrl();
    return true;
  }
  clearWorkbenchProjectShareCodeFromUrl();
  return true;
}

function getWorkbenchProjectShareCodeFromUrl() {
  if (typeof window === 'undefined') {
    return '';
  }

  const hash = window.location.hash ?? '';
  const queryIndex = hash.indexOf('?');
  if (queryIndex === -1) {
    return '';
  }

  return (
    new URLSearchParams(hash.slice(queryIndex + 1)).get(
      WORKBENCH_PROJECT_SHARE_PARAM
    ) ?? ''
  );
}

function getWorkbenchHashQueryParam(name) {
  if (typeof window === 'undefined') {
    return '';
  }
  const hash = window.location.hash ?? '';
  const queryIndex = hash.indexOf('?');
  if (queryIndex === -1) {
    return '';
  }
  return new URLSearchParams(hash.slice(queryIndex + 1)).get(name) ?? '';
}

function clearWorkbenchProjectShareCodeFromUrl() {
  clearWorkbenchHashQueryParam(WORKBENCH_PROJECT_SHARE_PARAM);
}

function clearWorkbenchHashQueryParam(name) {
  if (
    typeof window === 'undefined' ||
    typeof window.history?.replaceState !== 'function'
  ) {
    return;
  }

  const url = new URL(window.location.href);
  const hash = url.hash || '#/workbench';
  const queryIndex = hash.indexOf('?');
  if (queryIndex === -1) {
    return;
  }

  const routePath = hash.slice(0, queryIndex) || '#/workbench';
  const params = new URLSearchParams(hash.slice(queryIndex + 1));
  params.delete(name);
  url.hash = params.toString()
    ? `${routePath}?${params.toString()}`
    : routePath;
  window.history.replaceState(window.history.state, '', url.toString());
}

function openWorkbenchMachineAxisDialog() {
  if (IS_CN_BOSS_RELEASE) return;
  machineAxisDialogVisible.value = true;
}

function closeWorkbenchMachineAxisDialog() {
  machineAxisDialogVisible.value = false;
}

async function loadM11bMachineAxisFixture() {
  if (IS_CN_BOSS_RELEASE) return false;
  try {
    machineAxisDialogStatus.value = '正在载入 120 秒验收轴';
    const fixtureModule =
      await import('../../fixtures/machine-axis/m11-b-three-actor-authority.json');
    await importWorkbenchMachineAxisContract(
      fixtureModule.default,
      '已载入 M11-B 120 秒验收轴'
    );
  } catch (error) {
    showMachineAxisImportFailure(error);
  }
}

async function importWorkbenchMachineAxisContract(contract, statusText) {
  if (IS_CN_BOSS_RELEASE) { draftStatus.value='固定 Boss 验收版请导入三测项目 JSON；Machine Axis 不在本版范围。'; return false; }
  try {
    machineAxisDialogStatus.value = '正在验证 Machine Axis';
    machineAxisImportDiagnostics.value = [];
    await loadVerifiedCombatMechanicsPackage();
    const adapterModule =
      await import('../machine-axis/workbenchMachineAxisAdapter');
    const adapter = adapterModule.createWorkbenchMachineAxisAdapter();
    const imported = adapter.importContract(contract);
    const draft =
      adapterModule.createWorkbenchDraftFromMachineAxisImport(imported);
    if (!applyImportedProjectDraft(draft, statusText)) return false;
    machineAxisImportSession.value = {
      contract: imported.contract,
      actionResolutions: imported.actionResolutions,
      canonicalCompilation: imported.canonicalCompilation,
      canonicalRun: imported.canonicalRun,
    };
    machineAxisDialogVisible.value = true;
    await nextTick();
    machineAxisDialogStatus.value = [
      statusText,
      `${imported.contract.actions.length} 个机器输入`,
      `${canonicalTraceIndex.value.actionViews.length} 个实际执行项`,
    ].join(' · ');
    return true;
  } catch (error) {
    showMachineAxisImportFailure(error);
    return false;
  }
}

function showMachineAxisImportFailure(error) {
  const issues = Array.isArray(error?.issues) ? error.issues : [];
  machineAxisImportDiagnostics.value = issues.length
    ? issues.map(issue => ({
        severity: issue.severity ?? 'error',
        code: issue.code ?? 'machine-axis-import-invalid',
        path: issue.path ?? 'contract',
        message:
          issue.message ?? String(error?.message ?? 'Machine Axis 输入无效'),
        actionId: issue.actionId ?? null,
        hitIdentity: issue.hitIdentity ?? null,
      }))
    : [
        {
          severity: 'error',
          code: 'machine-axis-import-invalid',
          path: 'contract',
          message: String(error?.message ?? 'Machine Axis 输入无效'),
          actionId: null,
          hitIdentity: null,
        },
      ];
  machineAxisDialogStatus.value = 'Machine Axis 未导入，当前项目保持不变';
  machineAxisDialogVisible.value = true;
}

async function exportCurrentMachineAxis() {
  if (IS_CN_BOSS_RELEASE) return false;
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    machineAxisDialogStatus.value = 'Machine Axis 导出不可用';
    return false;
  }
  try {
    const adapterModule =
      await import('../machine-axis/workbenchMachineAxisAdapter');
    const contract = adapterModule.exportWorkbenchProjectToMachineAxis(
      project.value
    );
    const blob = new Blob([JSON.stringify(contract, null, 2)], {
      type: 'application/json',
    });
    const safeId =
      String(project.value.id ?? 'workbench')
        .replace(/[^a-z0-9_-]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'workbench';
    downloadWorkbenchBlob(blob, `${safeId}.machine-axis.json`);
    machineAxisDialogStatus.value = `已导出 ${contract.actions.length} 个机器输入`;
    machineAxisImportDiagnostics.value = [];
    return true;
  } catch (error) {
    showMachineAxisImportFailure(error);
    return false;
  }
}
function openProjectImport() {
  projectImportInput.value?.click?.();
}

async function importProjectFile(event) {
  const input = event?.target;
  const file = input?.files?.[0] ?? null;
  if (!file) {
    return;
  }

  try {
    await receiveWorkbenchProjectFile(file);
  } finally {
    input.value = '';
  }
}

async function receiveWorkbenchProjectFile(file, source = 'picker') {
  const sequence=++workbenchFileImportSequence;
  cancelCnCalculation();
  const receiver = await import('../domain/workbenchProjectFileReceiver');
  if(sequence!==workbenchFileImportSequence)return;
  await receiver.processWorkbenchProjectFile(file, {
    source,
    isCurrent:()=>sequence===workbenchFileImportSequence,
    onProject: applyImportedProjectDraft,
    onCnReport: (report,statusText)=>{cancelCnCalculation();cnCombatReportSessionId.value+=1;cnReportRecomputed.value=false;cnCombatReportKey.value='';cnCombatReport.value=report?markRaw(report):null;draftStatus.value=statusText;return true;},
    onCnInput: runCnInput,
    onCnRecoveredBattle: async (log, isCurrent) => {
      try { return await importCnRecoveredAxis(log, isCurrent); }
      catch (error) { if (isCurrent()) draftStatus.value = error.message; return false; }
    },
    onMachineAxis: importWorkbenchMachineAxisContract,
    onAnalysisReport: (report, validation, statusText) => {
      openWorkbenchAnalysisReport(report, statusText);
      importedAnalysisReportValidation.value = validation;
      return true;
    },
    onRuntimeCapture: async captures => {
      await ensureRuntimeDiagnosticsLoaded();
      applyImportedRuntimeSampleCaptures(captures);
    },
    onStatus: statusText => (draftStatus.value = statusText),
  });
}

function requestCnInitialFullCalculationIfNeeded() {
  cnPendingInitialFullCalc.value = Boolean(
    cnCompactWorkbench.value &&
      actionDrafts.value.length > 0 &&
      !cnRecoveredReplay.value
  );
}

function cancelCnQuietCalculation({ terminateActive = false, clearTimer = true } = {}) {
  if (clearTimer) {
    clearTimeout(cnAutoFullTimer);
    cnAutoFullTimer = null;
  }
  if (!cnFullReportRefreshing.value) return;
  cnCalculationSequence++;
  cnCalculationJob?.cancel({ terminateActive });
  cnCalculationJob = null;
  cnFullReportRefreshing.value = false;
}

function cancelCnCalculation() {
  clearTimeout(cnAutoFullTimer);
  cnAutoFullTimer = null;
  cnPendingInitialFullCalc.value = false;
  if(!cnCalculationJob&&!cnCalculationRunning.value&&!cnFullReportRefreshing.value)return;
  const wasExplicit = cnCalculationRunning.value;
  cnCalculationSequence++;cnCalculationJob?.cancel({ terminateActive: true });cnCalculationJob=null;cnCalculationRunning.value=false;cnFullReportRefreshing.value=false;
  if (wasExplicit) draftStatus.value='已取消三测计算';
}

async function runCnInput(input,fileName,inputOrigin='导入输入',timelineKey=null) {
  cancelCnCalculation();const sequence=++cnCalculationSequence;
  const openSession=++cnCombatReportSessionId.value;
  cnCombatReport.value=null;cnCombatReportKey.value='';cnCalculationRunning.value=true;draftStatus.value='正在计算三测输入';
  try {
    if (IS_CN_BOSS_RELEASE) input=applyCnBossReleaseScope(input);
    const {startCnHeadlessWorker}=await import('../features/workbench/cnHeadlessWorkerClient');
    if(sequence!==cnCalculationSequence)return false;
    cnCalculationJob=startCnHeadlessWorker(input,fileName);
    const report=await cnCalculationJob.promise;
    if(sequence!==cnCalculationSequence)return false;
    if(timelineKey&&timelineKey===cnTimelineInputKey.value)acceptCnTimelineReport(report,timelineKey);
    if(shouldApplyReportToOpenDialog({
      openMode:true,
      dialogCurrentlyOpen:Boolean(cnCombatReport.value),
      dialogRecomputed:cnReportRecomputed.value,
      sessionAtStart:openSession,
      currentSession:cnCombatReportSessionId.value,
    })){
      cnReportRecomputed.value=true;cnReportInputOrigin.value=inputOrigin;cnCombatReportKey.value=timelineKey??'';cnCombatReport.value=report?markRaw(report):null;draftStatus.value='三测计算完成，已打开结果';
    }else{
      draftStatus.value='三测计算完成';
    }
    return true;
  } catch(error) {
    if(sequence===cnCalculationSequence)draftStatus.value=`三测计算失败：${error.message}`;
    return false;
  } finally {
    if(sequence===cnCalculationSequence){cnCalculationRunning.value=false;cnCalculationJob=null;}
  }
}

function updateCnPlanningSwitchPlan(value) {
  recordWorkbenchHistorySnapshot();
  const first=[...actionDrafts.value].sort((a,b)=>a.startMs-b.startMs)[0];
  if(value.enabled&&!cnPlanningSwitchPlan.value.enabled&&!value.exits?.length&&
      first?.skillId===cnPlanningSource.value.catalog?.calculationSupport?.entryReference?.skillId)
    value={...value,initialControlled:'external'};
  projectTransport.value={...projectTransport.value,cnPlayerSwitchPlan:normalizeCnPlanningSwitchPlan(value,{planning:cnPlanning.value,actions:actionDrafts.value,teamSlots:teamSlots.value})};
  markDraftDirty();
}

function showCnInspector(mode) {
  if (!cnInspectorMode.value) cnInspectorAnchor = document.activeElement;
  cnInspectorMode.value = mode;
}

function closeCnInspector({ restoreFocus = true } = {}) {
  cnInspectorMode.value = '';
  cnFocusEquipSlotId.value = null;
  cnTimelineReviewIds.value = [];
  if (restoreFocus && cnInspectorAnchor?.isConnected) cnInspectorAnchor.focus({ preventScroll: true });
  cnInspectorAnchor = null;
}

async function toggleCnInspector(mode) {
  if (cnInspectorMode.value === mode) return closeCnInspector();
  showCnInspector(mode);
  await nextTick();
  cnInspectorCloseButton.value?.focus({ preventScroll: true });
}

async function openCnPlanningLaneControl({ kind, characterId }) {
  if (kind === 'character') {
    const index = teamSlots.value.findIndex(slot => slot.characterId === characterId);
    cnPlanningTeamControls.value?.openSlot(index);
    return;
  }
  if (kind === 'enemy' && cnCompactWorkbench.value) return toggleCnInspector('target');
  if (kind === 'kibo' && cnCompactWorkbench.value) {
    openCnKiboDirectModal(characterId);
    return;
  }
  if (kind !== 'kibo' && kind !== 'build') return;
  if (!selectCnPlanningActor(characterId)) return;
  if (cnCompactWorkbench.value) showCnInspector(kind === 'kibo' ? 'pet' : 'build');
  await nextTick();
  if (kind === 'kibo') cnPlanningPetSelectElement.value?.focus({ preventScroll: cnCompactWorkbench.value });
  else cnInspectorCloseButton.value?.focus({ preventScroll: true });
}

function changeCnLanePet(characterId, value) {
  if (selectCnPlanningActor(characterId)) updateCnPlanningCharacterPet(characterId, 'petId', value);
}

const cnPetCultivationNormalizers = {
  petFavorabilityLevel: normalizeCnPetFavorabilityLevel,
  potentialLevelsByAttrId: normalizeCnPetPotentialLevels,
  geneSlots: normalizeCnPetGeneSlots,
};

function updateCnPlanningCharacterPet(characterId, key, value) {
  const targetCharId = Number(characterId);
  const isCultivationField = Object.hasOwn(cnPetCultivationNormalizers, key);
  if (
    (!IS_CN_BOSS_RELEASE && !isPublicCnPlanning.value) ||
    !Number.isSafeInteger(targetCharId) ||
    targetCharId <= 0 ||
    (!isCultivationField && !['petId', 'petLevel', 'initialSp', 'signatureLevel', 'combatAttributes'].includes(key))
  ) {
    return;
  }
  const byCharacter = { ...cnPlanningPetByCharacter.value };
  const current = byCharacter[targetCharId];
  if (isCultivationField) {
    if (!current || !isPublicCnPlanning.value || cnRecoveredReplay.value ||
        cnPlanningBaselinesByCharacter.value[targetCharId]?.capturedOpeningPanel) return;
    const normalize = cnPetCultivationNormalizers[key];
    const next = normalize(value);
    if (JSON.stringify(next) === JSON.stringify(normalize(current[key]))) return;
    byCharacter[targetCharId] = { ...current, [key]: next };
  } else if (key === 'petId') {
    const pet = cnPlanningPets.value.find(row => row.id === Number(value));
    if (pet?.id === current?.petId) return;
    if (pet) {
      byCharacter[targetCharId] = isPublicCnPlanning.value
        ? buildCnDefaultPetSelection(pet)
        : { petId: pet.id, petLevel: pet.initialLevel, initialSp: pet.maxSp };
    } else delete byCharacter[targetCharId];
  } else if (key === 'combatAttributes' && byCharacter[targetCharId]) {
    const combatAttributes = { ...byCharacter[targetCharId].combatAttributes };
    if (value.value === '') delete combatAttributes[value.id];
    else combatAttributes[value.id] = Number(value.value);
    byCharacter[targetCharId] = { ...byCharacter[targetCharId], combatAttributes };
  } else if (byCharacter[targetCharId]) {
    byCharacter[targetCharId] = { ...byCharacter[targetCharId], [key]: value === '' ? null : Number(value) };
  }
  recordWorkbenchHistorySnapshot();
  projectTransport.value = { ...projectTransport.value, cnPlanningPetByCharacter: byCharacter };
  markDraftDirty();
}

function updateCnPlanningPet(key, value) {
  const characterId = cnPlanningActiveHero.value?.characterId;
  if (characterId != null) updateCnPlanningCharacterPet(characterId, key, value);
}

function handleCnLaneUpdateInitialEnergy({ characterId, value } = {}) {
  if (characterId == null) return;
  updateCnPlanningCharacterBaseline(characterId, { key: 'initialEnergy', value });
}

function handleCnLaneUpdatePetInitialEnergy({ characterId, petId, value } = {}) {
  if (cnRecoveredReplay.value || !Number.isFinite(value)) return;
  const header = cnLaneHeaderSummaries.value.find(row => row.characterId === characterId);
  const selection = header?.petEnergy;
  if (!selection || selection.petId !== petId || value < 0 || value > selection.maxSp || value === selection.initialSp) return;
  updateCnPlanningCharacterPet(characterId, 'initialSp', value);
}

function handleCnLaneUpdateSpecialResource({ characterId, elementId, value } = {}) {
  if (cnRecoveredReplay.value || characterId == null || elementId == null) return;
  const num = Number(value);
  if (!Number.isSafeInteger(num)) return;
  const targetCharId = Number(characterId);
  const currentBaseline = cnPlanningBaselinesByCharacter.value[targetCharId] ?? {};
  const nextMap = {
    ...(currentBaseline.initialSpecialResources ?? {}),
    [Number(elementId)]: num,
  };
  updateCnPlanningCharacterBaseline(targetCharId, {
    key: 'initialSpecialResources',
    value: nextMap,
  });
}

function handleCnLaneOpenDrawer({ characterId, tab = 'role', equipSlotId = null } = {}) {
  if (characterId != null) {
    selectCnPlanningActor(characterId);
  }
  const normalizedTab = ['role', 'soulessence', 'equipment', 'pet'].includes(tab) ? tab : 'role';
  if (cnCompactWorkbench.value) {
    if (['build', 'pet'].includes(cnInspectorMode.value)) {
      closeCnInspector({ restoreFocus: false });
    }
    void loadCnPlanningLoadoutCatalog();
    const slotNum = Number(equipSlotId);
    const resolvedSlot = Number.isSafeInteger(slotNum) && slotNum >= 1 && slotNum <= 5 ? slotNum : 1;
    const resolvedCharId =
      characterId != null
        ? Number(characterId)
        : (cnPlanningActiveHero.value?.characterId ?? null);
    cnDirectLoadoutModal.value = {
      open: true,
      mode: normalizedTab,
      initialEquipSlotId: resolvedSlot,
      characterId: resolvedCharId,
    };
    return;
  }
  cnCharacterCardTab.value = normalizedTab;
  if (equipSlotId != null) {
    cnFocusEquipSlotId.value = Number(equipSlotId);
    cnFocusEquipNonce.value += 1;
  } else {
    cnFocusEquipSlotId.value = null;
  }
  showCnInspector(normalizedTab === 'pet' ? 'pet' : 'build');
}

function handleCnLaneReorderSlot({ fromIndex, toIndex } = {}) {
  reorderCnTeamSlots(fromIndex, toIndex);
}

function handleCnQuickStart() {
  const targetExample =
    CN_BOSS_RELEASE_EXAMPLES.find(item => item.id === CN_PUBLIC_BETA_QUICK_START_EXAMPLE_ID) ??
    CN_BOSS_RELEASE_EXAMPLES[0];
  if (!targetExample) return;
  if (loadCnBossExample(targetExample.id)) {
    cnPendingInitialFullCalc.value = false;
    void nextTick(() => {
      if (cnPlanningCalculationSupport.value.supported) {
        void runCnPlanningCalculation({ openReport: false, quiet: true });
      }
    });
  }
}

function openCnAutoSearch() {
  const blockedReason = cnRecoveredReplay.value
    ? '实录轴已锁定。请新建自由规划方案后搜索，保留原实录。'
    : !cnPlanningActors.value.length ? '请先在时间轴选择至少一名出战角色。'
    : cnAppendQueue.value.length || cnNormalChainRunning.value || cnHandoffVerifyRunning.value ? '请等待动作追加完成，再打开自动搜轴。' : '';
  const teamLabel = cnPlanningActors.value.map(actor => {
    const petId = cnPlanningPetByCharacter.value[actor.characterId]?.petId;
    const pet = cnPlanningPets.value.find(row => row.id === petId);
    return pet ? `${actor.name}（${pet.name}）` : actor.name;
  }).join(' / ');
  const critLabel = ['非暴击', `固定种子 ${cnCritSeed.value}`, '暴击期望'][cnCritMode.value];
  // Keep keys on the opener while the lazy dialog is still mounting.
  cnAutoSearchButton.value?.focus({ preventScroll: true });
  cnAutoSearchSession.value = {
    project: blockedReason ? null : createWorkbenchProjectFileSnapshot({
      ...getCurrentWorkbenchScenarioState(),
      projectTransport: { ...projectTransport.value, cnPlanningReferenceBaseline: cnPlanningGlobalBaseline.value },
    }),
    key: cnTimelineInputKey.value, scenarioId: scenarioWorkspace.value.activeScenarioId,
    blockedReason, teamLabel, critLabel, enemyLabel: cnEnemySummary.value.name,
  };
}

watch([cnTimelineInputKey, () => scenarioWorkspace.value.activeScenarioId], ([key, scenarioId]) => {
  const session = cnAutoSearchSession.value;
  if (session && (session.key !== key || session.scenarioId !== scenarioId)) cnAutoSearchSession.value = null;
});

async function applyCnAutoSearchCandidate({ row, basis, windowMs }) {
  const session = cnAutoSearchSession.value;
  if (!session?.project || cnRecoveredReplay.value || session.key !== cnTimelineInputKey.value ||
      session.scenarioId !== scenarioWorkspace.value.activeScenarioId) return;
  const candidate = JSON.parse(row.projectText);
  const actions = normalizeCnPlanningActionDrafts(candidate.actionDrafts);
  const issues = validateCnPlanningActions(cnPlanning.value, actions, teamSlots.value);
  if (!actions.length || issues.length) {
    draftStatus.value = issues[0] ?? '候选轴没有可应用的动作';
    return;
  }

  cnAutoSearchSession.value = null;
  recordWorkbenchHistorySnapshot({ includeCnScoreView: true });
  actionDrafts.value = actions;
  actionRelations.value = [];
  cycleBoundaries.value = [];
  timelineDurationMs.value = normalizeWorkbenchTimelineDuration(candidate.durationMs);
  selectedActionId.value = actions[0].id;
  selectedActionIds.value = [actions[0].id];
  cnFocusItem.value = null;
  cnScoreWindowMs.value = windowMs;
  cnClockBasis.value = basis;
  projectTransport.value = {
    ...projectTransport.value,
    cnSearchClock: candidate.projectTransport.cnSearchClock,
    cnPlanningReferenceBaseline: { ...projectTransport.value.cnPlanningReferenceBaseline, requestedClockWindowMs: windowMs },
  };
  clearWorkbenchProjectTransientState();
  markDraftDirty();
  await nextTick();
  await runCnPlanningCalculation({ openReport: true });
}

function downloadCnAutoSearchCandidate({ row, rank }) {
  downloadWorkbenchBlob(new Blob([row.projectText], { type: 'application/json' }), `自动搜轴-候选-${rank}.promilia-workbench.json`);
}

function handleCnStripCalculate() {
  if (cnRecoveredReplay.value) {
    openCnRecoveredClockReport();
    return;
  }
  if (cnDragLiveActive.value || cnMovePreview.value?.active || actionLibraryTimelineEntryDrag.value?.active) {
    return;
  }
  if (cnFullReportViewState.value.status === 'ready') {
    void runCnPlanningCalculation({ openReport: true, policy: 'strict', resultMode: 'full' });
    return;
  }
  void runCnPlanningCalculation({ openReport: false });
}

function selectCnFocusItem(item) {
  if (!item) {
    cnFocusItem.value = null;
    return;
  }
  const { fromTimelineClick, ...normalizedItem } = item;
  cnFocusItem.value = normalizedItem;
  if (!fromTimelineClick && normalizedItem.kind === 'action' && normalizedItem.id) {
    selectAction({ actionId: normalizedItem.id, mode: 'replace' }, { updateCnFocus: false });
  }
  if (
    normalizedItem.kind === 'hit' &&
    cnCompactWorkbench.value &&
    !cnRecoveredReplay.value &&
    !cnFormalEntryLocked.value &&
    cnSettledDisplayReport.value?.kind === 'cn-edit-fast-report'
  ) {
    void upgradeCnEditFastForFocusHit(normalizedItem);
  }
}

function clearCnAnalysisFocus() {
  cnFocusItem.value = null;
  selectedActionId.value = '';
  selectedActionIds.value = [];
}

function openCnCombatReportWithLens({ lens = 'attribution' } = {}) {
  cnReportInitialLens.value = lens === 'source' ? 'source' : 'attribution';
  if (cnRecoveredReplay.value) {
    openCnRecoveredClockReport();
    return;
  }
  if (cnFormalEntryLocked.value) {
    draftStatus.value = cnDragLiveActive.value || cnMovePreview.value?.active || actionLibraryTimelineEntryDrag.value?.active
      ? '拖动实时预览中，松手后再查看完整战报'
      : cnActiveEditOverlay.value
        ? '当前存在待修正动作（部分结算），请先修正后再查看完整战报'
        : '当前为待重算的部分结算参照，请先点击「立即计算」完成核验后再查看完整战报';
    if (cnActiveEditOverlay.value) focusCnEditDiagnostic();
    return;
  }
  void runCnPlanningCalculation({ openReport: true, policy: 'strict', resultMode: 'full' });
}

function closeCnCombatReport() {
  if (cnHitOriginGraphSession.value?.origin === 'report') {
    cnHitOriginGraphSession.value = null;
  }
  cnOpenRecoveredClockCaptureId.value = null;
  cnCombatReport.value = null;
  cnCombatReportKey.value = '';
  cnCombatReportSessionId.value += 1;
}

function handleCnReportDialogCritMode(mode) {
  if (!cnCombatReportDialogCrit.value.editable) return;
  updateCnCritMode(mode);
}

function handleCnReportDialogCritSeed(seed) {
  if (!cnCombatReportDialogCrit.value.editable) return;
  updateCnCritSeed(seed);
}

function updateCnCritMode(mode) {
  const nextMode = Number(mode);
  if (![0, 1, 2].includes(nextMode) || cnRecoveredReplay.value) return;
  recordWorkbenchHistorySnapshot();
  const nextGlobal = {
    ...cnPlanningGlobalBaseline.value,
    ordinaryCritical: nextMode,
    ...(nextMode !== 0 ? { nativePanel: 1 } : {}),
  };
  const nextByCharacter = { ...(projectTransport.value.cnPlanningBaselinesByCharacter ?? {}) };
  for (const slot of teamSlots.value) {
    if (slot.characterId == null) continue;
    const prev = cnPlanningBaselinesByCharacter.value[slot.characterId] ?? nextGlobal;
    nextByCharacter[slot.characterId] = {
      ...prev,
      ordinaryCritical: nextMode,
      ...(nextMode !== 0 ? { nativePanel: 1 } : {}),
    };
  }
  projectTransport.value = {
    ...projectTransport.value,
    cnPlanningReferenceBaseline: nextGlobal,
    cnPlanningBaselinesByCharacter: nextByCharacter,
  };
  markDraftDirty();
}

function updateCnCritSeed(seed) {
  if (cnRecoveredReplay.value) return;
  const parsed = Number(seed);
  if (!Number.isFinite(parsed)) return;
  updateCnPlanningReferenceBaseline({ key: 'ordinaryCriticalSeed', value: Math.trunc(parsed) });
}

function updateCnPlanningCharacterBaseline(characterId, { key, value, fillRunes = false }) {
  const isSpecialResourceKey = key === 'initialSpecialResources';
  if (!isSpecialResourceKey && !Object.hasOwn(CN_PLANNING_REFERENCE_BASELINE, key)) return false;
  const targetCharId = Number(characterId);
  if (!Number.isSafeInteger(targetCharId) || targetCharId <= 0) return false;
  const baseForCharacter =
    cnPlanningBaselinesByCharacter.value[targetCharId] ?? cnPlanningGlobalBaseline.value;
  let normalizedValue = value;
  if (isSpecialResourceKey) {
    if (cnRecoveredReplay.value) return false;
    const sourceSnapshotId = cnPlanning.value.source?.sourceSnapshotId;
    const specs = getCnHeroSpecialResources(targetCharId, sourceSnapshotId);
    if (!specs.length) return false;
    normalizedValue = normalizeCnInitialSpecialResources(targetCharId, value, sourceSnapshotId);
    const prevNormalized = normalizeCnInitialSpecialResources(
      targetCharId,
      baseForCharacter.initialSpecialResources,
      sourceSnapshotId,
    );
    if (JSON.stringify(normalizedValue) === JSON.stringify(prevNormalized)) return false;
  }
  if (key === 'heroFavorabilityLevel') {
    if (!isPublicCnPlanning.value || cnRecoveredReplay.value || baseForCharacter.capturedOpeningPanel) return false;
    normalizedValue = normalizeCnHeroFavorabilityLevel(targetCharId, value);
    if (normalizedValue === normalizeCnHeroFavorabilityLevel(targetCharId, baseForCharacter.heroFavorabilityLevel)) return false;
  }
  if (key === 'initialEnergy') {
    const num = Number(value);
    if (!Number.isFinite(num)) return false;
    normalizedValue = clampNumber(Math.round(num), 0, 100);
  }
  recordWorkbenchHistorySnapshot();
  const next = { ...baseForCharacter };
  if (isSpecialResourceKey) {
    if (Object.keys(normalizedValue).length > 0) {
      next.initialSpecialResources = normalizedValue;
    } else {
      delete next.initialSpecialResources;
    }
  } else {
    next[key] = normalizedValue;
  }
  if (key === 'talentRank') {
    const cultivationCatalog = getCnCultivationCatalogForSource(cnPlanning.value.source?.sourceSnapshotId);
    next.talentRunes = fillRunes && cultivationCatalog
      ? resolveCnTalentRunesForRank(cultivationCatalog, targetCharId, normalizedValue)
      : [];
    const cap =
      cnPlanningCalculationSupport.value.talentRanks?.find(rank => rank.rank === normalizedValue)?.levelLimit ??
      (cultivationCatalog?.tables?.talent_rank ?? []).find(
        row => Number(row.heroId) === targetCharId && Number(row.rank) === Number(normalizedValue),
      )?.rankLevelLimit;
    if (Number.isSafeInteger(cap) && next.characterLevel > cap) next.characterLevel = cap;
  }
  if (key === 'nativePanel' && !normalizedValue) {
    next.nativeLoadout = 0;
    next.ordinaryCritical = 0;
  }
  if (key === 'nativeLoadout' && normalizedValue && !next.nativePanel) {
    next.nativePanel = 1;
  }
  if (key === 'soulessenceRank' || key === 'soulessenceId') {
    const cap = cnPlanningLoadoutCatalog.value?.tables.soulessence_rank.find(
      row => row.relatedId === next.soulessenceId && row.rank === next.soulessenceRank
    )?.rankLevelLimit;
    if (Number.isSafeInteger(cap) && next.soulessenceLevel > cap) next.soulessenceLevel = cap;
  }
  const shared = [
    'targetDefense',
    'targetToughness',
    'targetShieldValue',
    'targetJointStrikeEnemyId',
    'targetEnemyPreset',
    'maxHp',
    'skillTimelineEnabled',
    'npcCombatFrame',
    'ordinaryCritical',
    'ordinaryCriticalSeed',
  ].includes(key);
  const firstSlotCharId = teamSlots.value[0]?.characterId ?? cnPlanningActors.value[0]?.characterId;
  const nextForGlobal = Object.hasOwn(next, 'initialSpecialResources')
    ? (() => { const copy = { ...next }; delete copy.initialSpecialResources; return copy; })()
    : next;
  const nextGlobal = shared
    ? { ...cnPlanningGlobalBaseline.value, [key]: normalizedValue }
    : isSpecialResourceKey
      ? (() => {
          const copy = { ...cnPlanningGlobalBaseline.value };
          delete copy.initialSpecialResources;
          return copy;
        })()
      : cnPlanningActors.value.length < 2 || Number(firstSlotCharId) === targetCharId
        ? nextForGlobal
        : cnPlanningGlobalBaseline.value;
  if (key === 'nativePanel' && !normalizedValue && nextGlobal.ordinaryCritical) {
    nextGlobal.ordinaryCritical = 0;
  }
  const preservedBaselines = shared
    ? { ...(projectTransport.value.cnPlanningBaselinesByCharacter ?? {}) }
    : {
        ...cnPlanningBaselinesByCharacter.value,
        ...(projectTransport.value.cnPlanningBaselinesByCharacter ?? {}),
      };
  projectTransport.value = {
    ...projectTransport.value,
    cnPlanningReferenceBaseline: nextGlobal,
    cnPlanningBaselinesByCharacter: {
      ...preservedBaselines,
      [targetCharId]: next,
    },
  };
  markDraftDirty();
  return true;
}

function updateCnPlanningReferenceBaseline({ key, value }) {
  const characterId = cnPlanningActiveHero.value?.characterId;
  if (characterId != null) {
    updateCnPlanningCharacterBaseline(characterId, { key, value });
    return;
  }
  if (!Object.hasOwn(CN_PLANNING_REFERENCE_BASELINE, key)) return;
  recordWorkbenchHistorySnapshot();
  const nextGlobal = { ...cnPlanningGlobalBaseline.value, [key]: value };
  projectTransport.value = { ...projectTransport.value, cnPlanningReferenceBaseline: nextGlobal };
  markDraftDirty();
}

defineExpose({
  updateCnPlanningCharacterBaseline,
  reorderCnTeamSlots,
});

function cancelCnTimelinePreview(){
  cnTimelineSequence++;clearTimeout(cnTimelineTimer);cnTimelineTimer=null;
  cnTimelineJob?.cancel();cnTimelineJob=null;
}
function clearCnEditOverlay() {
  cnEditOverlay.value = null;
  cnEditOverlayKey.value = '';
  cnEditOverlayContextKey.value = '';
  cnEditOverlayError.value = '';
}
function acceptCnEditPartialOverlay(overlay, key, errorText = '') {
  clearCnDragLiveBridge();
  cnEditOverlay.value = overlay ? markRaw(overlay) : null;
  cnEditOverlayKey.value = overlay ? key : '';
  cnEditOverlayContextKey.value = overlay ? cnEditOverlayContextSignature.value : '';
  cnEditOverlayError.value = overlay ? String(errorText || '') : '';
  if (cnHitOriginGraphSession.value?.origin === 'panel') {
    cnHitOriginGraphSession.value = null;
  }
}
function focusCnEditDiagnostic(targetActionId = null) {
  const diagnostics = cnFullReportViewState.value.diagnostics ?? [];
  if (!diagnostics.length) return;
  if (targetActionId && diagnostics.some(d => d?.rootActionId === targetActionId)) {
    locateCnPlanningAction(targetActionId);
    return;
  }
  const currentIdx = diagnostics.findIndex(d => d?.rootActionId === selectedActionId.value);
  const nextDiag = currentIdx >= 0
    ? diagnostics[(currentIdx + 1) % diagnostics.length]
    : diagnostics[0];
  if (nextDiag?.rootActionId) {
    locateCnPlanningAction(nextDiag.rootActionId);
  }
}
function acceptCnTimelineReport(report,key){
  if (
    report?.kind === 'cn-headless-timeline-preview' &&
    key === cnTimelineReportKey.value &&
    isCnVisualTimelineReport(cnTimelineReport.value)
  ) {
    if (key === cnTimelineInputKey.value && Array.isArray(report.handoffGuides) && report.handoffGuides.length) {
      mergeCnVerifiedHandoffGuides(key, report.handoffGuides, {
        contextKey: cnHandoffContextKey.value,
        actionsSig: cnHandoffActionsSignature(actionDrafts.value),
      });
    }
    return;
  }
  // A full report may follow a whole-chain transaction with a different Worker
  // command key. Retain only the evidence for this exact committed input.
  if(isCnVisualTimelineReport(report)&&key===cnTimelineReportKey.value&&cnTimelineReport.value){
    const display=cnTimelineReport.value;
    const preservedHandoff=report.handoffGuides?.length?report.handoffGuides:display.handoffGuides;
    const preservedStaticHints=report.staticHandoffHints?.length?report.staticHandoffHints:display.staticHandoffHints;
    if(!report.displayFacts&&display.displayFacts){
      const canProjectCompletions=report.kind==='cn-headless-result-report'&&Array.isArray(report.deltas);
      const preservedCompletions=canProjectCompletions
        ? projectCnFullReportActionCompletions(report,display.displayFacts)
        : (Array.isArray(report.actionCompletions)
          ? report.actionCompletions
          : (display.kind==='cn-headless-result-report'&&Array.isArray(display.actionCompletions)
            ? display.actionCompletions
            : undefined));
      report={...report,displayFacts:display.displayFacts,normalContinuations:display.normalContinuations,
        ...(preservedCompletions?{actionCompletions:preservedCompletions}:{}),
        ...(preservedHandoff?{handoffGuides:preservedHandoff}:{}),
        ...(preservedStaticHints?{staticHandoffHints:preservedStaticHints}:{})};
    }else if((!report.handoffGuides?.length&&preservedHandoff)||(!report.staticHandoffHints?.length&&preservedStaticHints)){
      report={...report,
        ...(preservedHandoff?{handoffGuides:preservedHandoff}:{}),
        ...(preservedStaticHints?{staticHandoffHints:preservedStaticHints}:{})};
    }
  }
  const rawReport = report ? markRaw(report) : null;
  const contextKey = cnHandoffContextKey.value;
  if (cnVerifiedHandoffGuides.value.contextKey && cnVerifiedHandoffGuides.value.contextKey !== contextKey) {
    cnVerifiedHandoffGuides.value = { contextKey: '', buckets: new Map() };
  }
  if (key === cnTimelineInputKey.value && Array.isArray(rawReport?.handoffGuides) && rawReport.handoffGuides.length) {
    mergeCnVerifiedHandoffGuides(key, rawReport.handoffGuides, {
      contextKey,
      actionsSig: cnHandoffActionsSignature(actionDrafts.value),
    });
  }
  cnTimelineReport.value=rawReport;cnTimelineReportKey.value=key;cnTimelineStatus.value='ready';cnTimelineError.value='';
  if (isCnVisualTimelineReport(rawReport)) {
    clearCnDragLiveBridge();
    clearCnEditOverlay();
    cnLastFullResultReport.value = rawReport;
    cnLastFullResultCritKey.value = `${cnCritMode.value}:${cnCritSeed.value}`;
  }
}
function prepareCnPlanningInputSnapshot(overrideActions = null){
  if(!cnPlanningCalculationSupport.value.supported)throw new Error(cnPlanningCalculationSupport.value.issues.join('；'));
  const key=cnTimelineInputKey.value;
  const actions=Array.isArray(overrideActions)?overrideActions:actionDrafts.value;
  const switchState=Array.isArray(overrideActions)
    ? inspectCnPlanningSwitchPlan({plan:cnPlanningSwitchPlan.value,planning:cnPlanning.value,actions,teamSlots:teamSlots.value})
    : cnPlanningSwitchState.value;
  const options=JSON.parse(JSON.stringify({planning:cnPlanning.value,actions,teamSlots:teamSlots.value,observationMs:timelineDurationMs.value,
    ...cnCultivationPlanningOptions(),
    baseline:cnPlanningExecutionBaseline.value,baselinesByCharacter:cnPlanningBaselinesByCharacter.value,initialActorId:switchState.initialActorId,playerSwitches:switchState.playerSwitches}));
  return {key,options};
}
function openCnBattleLab() {
  cnLabOpenLog.value = false;
  cnLabStarted.value = true;
  cnLabOpen.value = true;
}
function openCnRecoveredClockReport() {
  if (!cnRecoveredClockReport.value) {
    openCnRecoveredLog();
    return;
  }
  cnOpenRecoveredClockCaptureId.value = cnRecoveredReplay.value.captureId;
}
function openRawCnReplayReport() {
  closeCnCombatReport();
  openCnRecoveredLog();
}
function openCnRecoveredLog() {
  cnLabOpenLog.value = true;
  cnLabStarted.value = true;
  cnLabOpen.value = true;
}
function closeCnBattleLab() {
  cnLabOpen.value = false;
  void nextTick(() => cnLabButton.value?.focus());
}

async function importCnRecoveredAxis(log, isCurrent = () => true) {
  if (!isPublicCnPlanning.value) throw new Error('请在公测工作台创建国服战报排轴。');
  const logs = log.abyssRounds ?? [log];
  if (scenarioWorkspace.value.scenarios.length + logs.length > MAX_WORKBENCH_SCENARIOS) {
    throw new Error(`方案数量已达上限（${MAX_WORKBENCH_SCENARIOS}）`);
  }
  const activeId = scenarioWorkspace.value.activeScenarioId;
  const {CN_PLANNING_CATALOGS}=await import('../data/cnCurrentPlanningCatalog');
  const catalog=CN_PLANNING_CATALOGS.find(row=>row.sourceSnapshotId==='cn-pc-3217420-planning');
  const plans = await Promise.all(logs.map(async log => {
    const id = globalThis.crypto.randomUUID();
    const programs = await loadCnRecoveredChargingPrograms(log, catalog);
    return { id, log, restored: createCnRecoveredBattleAxis(log, catalog, id, programs) };
  }));
  if (!isCurrent()) return false;
  if (activeId !== scenarioWorkspace.value.activeScenarioId) throw new Error('当前方案已切换，请重新发起导入。');
  const { saveCnRecoveredBattle } = await import('../domain/cnRecoveredBattleStorage');
  const stored = (await Promise.allSettled(plans.map(plan => saveCnRecoveredBattle(plan.id, plan.log))))
    .every(result => result.status === 'fulfilled');
  if (!isCurrent()) return false;
  if (activeId !== scenarioWorkspace.value.activeScenarioId) throw new Error('当前方案已切换，请重新发起导入。');

  let workspace = scenarioWorkspace.value;
  let current = createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState());
  let added;
  for (const { restored } of plans) {
    const draft = createCnBossReleaseDraft(createWorkbenchScenarioDraftSnapshot(), 'blank-team', catalog);
    draft.teamSlots = draft.teamSlots.map((slot, index) => ({ ...slot, characterId: restored.heroIds[index] ?? null }));
    draft.actionDrafts = restored.actions;
    draft.durationMs = restored.durationMs;
    draft.selection = { ...draft.selection, characterId: restored.initialCharacterId };
    draft.projectTransport.cnPlanningPetByCharacter = restored.petDeployments;
    draft.projectTransport.cnPlayerSwitchPlan = { initialCharacterId: restored.initialCharacterId };
    draft.projectTransport.cnRecoveredBattle = restored.replay;
    const next = createWorkbenchScenarioDraftSnapshot(draft);
    added = addWorkbenchScenarioFromDraft(workspace, current, next, `${restored.replay.name} · 实战轴`);
    if (!added.changed) throw new Error('当前工作区无法加入战报方案。');
    workspace = added.workspace;
    current = next;
  }
  cancelCnCalculation();
  const active = plans.at(-1);
  cnRecoveredRecord.value = { id: active.id, log: active.log };
  applyWorkspaceScenarioMutation(added, stored ? '已从战报创建排轴' : '已创建排轴，明细仅在本次页面可用');
  if (cnLabOpen.value) closeCnBattleLab();
  return true;
}
async function getCnPlanningWorker(purpose='timeline'){
  const {createCnPlanningWorkerClient}=await import('../features/workbench/cnHeadlessWorkerClient');
  if(cnPlanningWorkerDisposed)throw new Error('工作台已关闭');
  const existing=purpose==='gesture'?cnGesturePlanningWorker:cnPlanningWorker;
  if(existing)return existing;
  // A canceled intermediate pointer position must not tear down the prepared
  // timeline realm. Both clients execute the same canonical Worker protocol.
  const client=createCnPlanningWorkerClient({onPerformance:sample=>{
    for(const [key,operation] of [['prepareInputMs','cnWorkerPrepare'],['compileMs','cnWorkerCompile'],['simulateMs','cnWorkerSimulation'],
      ['reportMs','cnWorkerReport'],['roundTripMs','cnWorkerRoundTrip'],['postMessageMs','cnWorkerPostMessage']])
      if(Number.isFinite(sample[key]))recordWorkbenchPerformanceDuration(operation,sample[key]);
  }});
  if(purpose==='gesture')cnGesturePlanningWorker=client;else cnPlanningWorker=client;
  return client;
}
async function updateCnTimelinePreview(){
  const sequence=++cnTimelineSequence;
  try{
    const {key,options}=prepareCnPlanningInputSnapshot();
    if(sequence!==cnTimelineSequence||key!==cnTimelineInputKey.value)return;
    const client=await getCnPlanningWorker();
    if(sequence!==cnTimelineSequence)return;
    const handoffQueries = buildCnTimelineObserveQueries(options.actions);
    cnTimelineJob=client.start(options,'工作台占轴预览',{
      bossScope:IS_CN_BOSS_RELEASE,
      resultMode:'timeline',
      ...(handoffQueries.length ? { handoffQueries } : {}),
    });
    const report=await cnTimelineJob.promise;
    if(sequence===cnTimelineSequence&&key===cnTimelineInputKey.value)acceptCnTimelineReport(report,key);
  }catch(error){if(sequence===cnTimelineSequence){cnTimelineStatus.value='blocked';cnTimelineError.value=error.message;}}
  finally{if(sequence===cnTimelineSequence)cnTimelineJob=null;}
}
function closeCnTimelineReview() {
  cnReviewEnabled.value = false;
  cnTimelineReviewIds.value = [];
  if (cnInspectorMode.value === 'review') closeCnInspector({ restoreFocus: false });
}

function toggleCnTimelineReview() {
  if (cnVisibleTimelineReview.value) return closeCnTimelineReview();
  cnReviewEnabled.value = true;
  if (cnRecoveredReplay.value) return;
  return runCnPlanningCalculation({ openReport: false });
}

function selectCnTimelineReview({ ids }) {
  if (cnRecoveredReview.value && ids.some(id => cnRecoveredReview.value.details[id])) cnReviewEnabled.value = true;
  if (!cnVisibleTimelineReview.value) return;
  cnTimelineReviewIds.value = ids;
  if (cnCompactWorkbench.value && ids.length) showCnInspector('review');
}

function locateCnPlanningAction(actionId) {
  const action = cnPlanningActions.value.find(item => item.id === actionId);
  if (!action) return;
  selectAction({ actionId, mode: 'replace' });
  if (cnInspectorMode.value === 'review') closeCnInspector({ restoreFocus: false });
  void cnTimelineGrid.value?.revealPlanningAction?.(action);
}

function locateNextCnConflict() {
  const conflicts = cnConflictActions.value;
  if (conflicts.length) locateCnPlanningAction(conflicts[(cnSelectedConflictIndex.value + 1) % conflicts.length].id);
}

function resumeCnPlanningCalculationIfOpen() {
  return runCnPlanningCalculation({ openReport: 'if-open', quiet: false });
}

function resumeCnPlanningCalculationInPlace() {
  return runCnPlanningCalculation({ openReport: false, quiet: false });
}

async function runCnPlanningCalculation({ openReport = true, quiet = false, policy = null, resultMode = null, verifyCanonicalHashes = false } = {}) {
  const openSession = cnCombatReportSessionId.value;
  if(cnAppendQueue.value.length||cnNormalChainRunning.value||cnHandoffVerifyRunning.value){
    if(!quiet){
      cnAppendCompletion.add(
        openReport === 'if-open'
          ? resumeCnPlanningCalculationIfOpen
          : openReport === false
            ? resumeCnPlanningCalculationInPlace
            : runCnPlanningCalculation
      );
      draftStatus.value='等待动作追加完成后计算完整轴';
    }
    return false;
  }
  if (!cnPlanningCalculationSupport.value.supported) {
    if (!quiet) draftStatus.value = cnPlanningCalculationSupport.value.issues.join('；');
    return false;
  }
  if (openReport === true && cnFormalEntryLocked.value) {
    if (!quiet) {
      draftStatus.value = cnDragLiveActive.value || cnMovePreview.value?.active || actionLibraryTimelineEntryDrag.value?.active
        ? '拖动实时预览中，松手后再查看完整战报'
        : cnActiveEditOverlay.value
          ? '当前存在待修正动作（部分结算），请先修正后再查看完整战报'
          : '当前为待重算的部分结算参照，请先点击「立即计算」完成核验后再查看完整战报';
    }
    if (cnActiveEditOverlay.value) focusCnEditDiagnostic();
    return false;
  }
  const formalRequest = openReport === true || openReport === 'if-open' || verifyCanonicalHashes === true;
  const effectiveResultMode = formalRequest ? 'full' : (resultMode === 'edit-fast' ? 'edit-fast' : 'full');
  const currentReport = cnTimelineReportKey.value === cnTimelineInputKey.value ? cnTimelineReport.value : null;
  const cachedReport = formalRequest
    ? cnFullResultReport.value
    : effectiveResultMode === 'edit-fast'
      ? (isCnVisualTimelineReport(currentReport) ? currentReport : null)
      : (currentReport?.kind === 'cn-headless-result-report' ? currentReport : null);
  if(cachedReport){
    clearCnDragLiveBridge();
    clearCnEditOverlay();
    cnFullReportError.value = '';
    if(shouldApplyReportToOpenDialog({
      openMode: openReport,
      dialogCurrentlyOpen: Boolean(cnCombatReport.value),
      dialogRecomputed: cnReportRecomputed.value,
      sessionAtStart: openSession,
      currentSession: cnCombatReportSessionId.value,
    })){
      cnReportRecomputed.value=true;cnReportInputOrigin.value='页面规划与参考面板';cnCombatReport.value=cachedReport;cnCombatReportKey.value=cnTimelineReportKey.value;
    }
    return true;
  }
  const requestPolicy = policy ?? (
    cnCompactWorkbench.value && isPublicCnPlanning.value && !cnRecoveredReplay.value && !formalRequest
      ? 'edit-partial-v1'
      : 'strict'
  );
  cancelCnCalculation();
  cnPendingInitialFullCalc.value = false;
  const sequence = ++cnCalculationSequence;
  const gestureEpochAtStart = cnGestureEpoch.value;
  cnFullReportError.value = '';
  if (quiet) cnFullReportRefreshing.value = true;
  else {
    cnCalculationRunning.value = true;
    draftStatus.value = '正在准备页面规划的参考计算';
  }
  try {
    const {key,options}=prepareCnPlanningInputSnapshot();
    const client=await getCnPlanningWorker();
    if (sequence !== cnCalculationSequence || gestureEpochAtStart !== cnGestureEpoch.value) return false;
    const revision = ++cnEditOverlayRevisionSeq;
    cnCalculationJob=client.start(
      // An open dialog or lazy hit/graph upgrade needs complete canonical fingerprints.
      formalRequest ? { ...options, verifyCanonicalHashes: true } : options,
      `页面规划：${cnPlanningActiveHero.value?.name??'角色'}来源参考`,
      { bossScope: IS_CN_BOSS_RELEASE, resultMode: effectiveResultMode, policy: requestPolicy, revision },
    );
    const result=await cnCalculationJob.promise;
    if(
      sequence!==cnCalculationSequence ||
      gestureEpochAtStart!==cnGestureEpoch.value ||
      key!==cnTimelineInputKey.value
    )return false;
    cancelCnTimelinePreview();
    if (result?.kind === 'cn-edit-partial-result' && result.partial === true && result.editOverlay) {
      if (result.editOverlay.revision != null && result.editOverlay.revision !== revision) return false;
      acceptCnEditPartialOverlay(result.editOverlay, key, result.error || '');
      cnFullReportError.value = '';
      if (!quiet) {
        const count = Array.isArray(result.editOverlay.diagnostics) ? result.editOverlay.diagnostics.length : 0;
        draftStatus.value = count > 0
          ? `部分结算完成：${count} 项动作待修正`
          : '部分结算完成（存在待修正动作）';
      }
      return false;
    }
    if (formalRequest && !isCnFormalPlanningReport(result)) {
      throw new Error('正式战报缺少完整计算指纹');
    }
    clearCnEditOverlay();
    acceptCnTimelineReport(result,key);
    cnFullReportError.value = '';
    const appliedToDialog = shouldApplyReportToOpenDialog({
      openMode: openReport,
      dialogCurrentlyOpen: Boolean(cnCombatReport.value),
      dialogRecomputed: cnReportRecomputed.value,
      sessionAtStart: openSession,
      currentSession: cnCombatReportSessionId.value,
    });
    if(appliedToDialog){
      cnReportRecomputed.value=true;cnReportInputOrigin.value='页面规划与参考面板';cnCombatReport.value=cnTimelineReport.value;cnCombatReportKey.value=key;
    }
    if (!quiet) draftStatus.value=appliedToDialog?'计算完成，已打开报告':'计算完成，已更新轴上复盘';
    return true;
  } catch (error) {
    if (sequence === cnCalculationSequence && gestureEpochAtStart === cnGestureEpoch.value) {
      cnCalculationRunning.value = false;
      cnFullReportRefreshing.value = false;
      clearCnDragLiveBridge();
      clearCnEditOverlay();
      cnFullReportError.value = error?.message || '计算失败';
      if (!quiet) draftStatus.value = `规划计算不可用：${error.message}`;
    }
    return false;
  }finally{
    if(sequence===cnCalculationSequence){
      cnCalculationRunning.value=false;
      cnFullReportRefreshing.value=false;
      cnCalculationJob=null;
    }
  }
}

function closeAnalysisReport() {
  if (analysisReportPngExporting.value) {
    return false;
  }
  analysisReportDialogVisible.value = false;
  analysisReportReproducibilityAudit.value = null;
  return true;
}

function locateImportedAnalysisReportSource({
  role = 'current',
  actionId = '',
  statePointId = '',
  frameIndex = null,
} = {}) {
  const source = importedAnalysisReport.value?.sources?.find(
    item => item.role === role
  );
  if (!source?.scenarioDraft) {
    draftStatus.value = '分析报告来源不可用';
    return false;
  }
  const result = addWorkbenchScenarioFromDraft(
    scenarioWorkspace.value,
    createWorkbenchScenarioDraftSnapshot(getCurrentWorkbenchScenarioState()),
    source.scenarioDraft,
    `报告：${source.label}`
  );
  if (!result.changed && result.reason === 'scenario-limit-reached') {
    draftStatus.value = `方案数量已达上限（${MAX_WORKBENCH_SCENARIOS}）`;
    return false;
  }
  if (!applyWorkspaceScenarioMutation(result, '已从分析报告恢复来源')) {
    return false;
  }
  closeAnalysisReport();
  if (!actionId) {
    return true;
  }
  return focusScenarioComparisonAction(
    { actionId, statePointId, frameIndex },
    {
      focusSource: 'analysis-report',
      changeSummary: '已从分析报告恢复来源并定位动作',
      label: '分析报告',
    }
  );
}

function receiveDroppedWorkbenchProjectFiles(files) {
  if (files.length !== 1) {
    draftStatus.value = '一次只能导入一个项目文件';
    return;
  }
  void receiveWorkbenchProjectFile(files[0], 'drop');
}

function applyImportedRuntimeSampleCaptures(captures) {
  const binding = bindWorkbenchRuntimeSampleCaptures({
    captures,
    project: project.value,
    selectedActionId: selectedActionId.value,
  });
  if (
    binding.summary.boundCaptureCount === 0 ||
    binding.summary.rejectedCaptureCount > 0
  ) {
    draftStatus.value = '实测绑定失败';
    return;
  }

  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  recordWorkbenchHistorySnapshot();
  runtimeSampleCaptures.value = mergeWorkbenchRuntimeSampleCaptures(
    runtimeSampleCaptures.value,
    binding.captures
  );
  projectShareUrl.value = '';
  clearWorkbenchProjectTransientState();
  applyActionMutationRuntimeSyncRequest({
    fallbackActionId: selectedActionId.value,
    runtimeReviewState,
    affectedActionIds: binding.summary.actionIds,
  });

  const snapshot = saveWorkbenchDraft(
    getLocalStorage(),
    getWorkbenchDraftState()
  );
  const statusText = `已导入实测 ${binding.summary.boundCaptureCount} 组`;
  draftStatus.value = snapshot ? statusText : `${statusText}（未持久化）`;
}

function applyImportedProjectDraft(draft, statusText) {
  if(IS_CN_BOSS_RELEASE) {
    const issue=[draft,...(draft.scenarioWorkspace?.scenarios??[]).map(item=>item.draft)]
      .flatMap(item=>inspectCnBossReleaseActions({planning:item?.cnPlanning,actions:item?.actionDrafts,teamSlots:item?.teamSlots}))[0];
    if(issue){draftStatus.value=`${issue} 当前方案未覆盖。`;return false;}
  }
  const planningIssue = [draft, ...(draft.scenarioWorkspace?.scenarios ?? []).map(item => item.draft)]
    .filter(item => item?.cnPlanning?.mode === CN_PLANNING_MODE)
    .flatMap(item => validateCnPlanningActions(item.cnPlanning, item.actionDrafts, item.teamSlots))[0];
  if (planningIssue) {
    draftStatus.value = `规划来源不兼容，当前方案未覆盖：${planningIssue}`;
    return false;
  }
  const incompatibleSource = [draft, ...(draft.scenarioWorkspace?.scenarios ?? []).map(item => item.draft)]
    .map(item => resolveCnPlanningSource(item?.cnPlanning))
    .find(result => result.status === 'source-unavailable');
  if (incompatibleSource) {
    draftStatus.value = `来源不兼容，当前方案未覆盖：${incompatibleSource.issues.join('；')}`;
    return false;
  }
  if (draft.cnPlanning?.mode === CN_PLANNING_MODE) {
    const source = resolveCnPlanningSource(draft.cnPlanning);
    if (source.status !== 'ready') {
      draftStatus.value = `来源不兼容，当前方案未覆盖：${source.issues.join('；')}`;
      return false;
    }
    projectShareUrl.value = '';
    applyDraftState(draft);
    clearWorkbenchProjectTransientState();
    requestCnInitialFullCalculationIfNeeded();
    undoHistoryStack.value = [];
    redoHistoryStack.value = [];
    const snapshot = saveWorkbenchDraft(getLocalStorage(), getWorkbenchDraftState());
    draftStatus.value = snapshot ? statusText : `${statusText}（未持久化）`;
    return true;
  }
  machineAxisImportSession.value = null;
  const compatibility = createWorkbenchProfileCompatibilityReport(draft);
  if (!compatibility.importAllowed) {
    draftStatus.value = '项目机制配置不兼容';
    return false;
  }
  const gameDataCompatibility = getWorkbenchGameDataCompatibilityReport(draft);
  if (!gameDataCompatibility.importAllowed) {
    draftStatus.value = '项目游戏数据不兼容';
    return false;
  }
  projectShareUrl.value = '';
  applyDraftState(draft);
  clearWorkbenchProjectTransientState();
  undoHistoryStack.value = [];
  redoHistoryStack.value = [];
  const snapshot = saveWorkbenchDraft(
    getLocalStorage(),
    getWorkbenchDraftState()
  );
  draftStatus.value = snapshot ? statusText : `${statusText}（未持久化）`;
  if (draft.runtimeSampleCaptures?.length) {
    void ensureRuntimeDiagnosticsLoaded();
  }
  return true;
}

function resetDraft() {
  clearWorkbenchDraft(getLocalStorage());
  projectShareUrl.value = '';
  applyDraftState({
    ...createDefaultWorkbenchDraftState(),
    mechanicsProfileSelection:
      createVerifiedWorkbenchMechanicsProfileSelection(),
  });
  clearWorkbenchProjectTransientState();
  undoHistoryStack.value = [];
  redoHistoryStack.value = [];
  draftStatus.value = '已重置草稿';
}

function applyDraftState(draft) {
  closeLoadoutPicker();
  const normalizedDraft = createWorkbenchDraftSnapshot(
    draft,
    draft?.savedAt ?? null
  );
  gameDataBinding.value = normalizeWorkbenchGameDataBinding(
    normalizedDraft.gameDataBinding
  );
  configurationLibrary.value = cloneWorkbenchHistoryValue(
    normalizedDraft.configurationLibrary
  );
  scenarioWorkspace.value = cloneWorkbenchHistoryValue(
    normalizedDraft.scenarioWorkspace
  );
  applyWorkbenchScenarioDraftState(normalizedDraft);
  if (!isCnPlanning.value) migrateLegacyNormalAttackDrafts();
}

function migrateLegacyNormalAttackDrafts() {
  const migration = migrateLegacyAttackInputActionDrafts(actionDrafts.value, {
    resolveMapping: action =>
      getVerifiedCombatActionMapping({
        type: action.type,
        skillId: action.skillId,
        actionVariantIndex:
          action.actionVariantIndex ?? action.damageSegmentIndex ?? 0,
        actor: { characterId: action.actorCharacterId },
      }),
    createActionId: createNextActionIdFromUsedIds,
  });
  if (!migration.changed) return migration;
  actionDrafts.value = normalizeWorkbenchActionDrafts(
    migration.actions,
    selection.value,
    teamSlots.value
  );
  actionRelations.value = normalizeWorkbenchActionRelations(
    actionRelations.value,
    actionDrafts.value
  );
  if (migration.unresolvedActionIds.length) {
    draftStatus.value = `旧普攻有 ${migration.unresolvedActionIds.length} 项无法唯一拆分`;
  }
  return migration;
}

function applyWorkbenchScenarioDraftState(draft) {
  cancelCnPlanningAppends();
  cnTimelineReport.value=null;cnTimelineReportKey.value='';
  cnFocusItem.value = null;
  cnHitOriginGraphSession.value = null;
  cnReportRevisionEpoch.value += 1;
  cnLastFullResultReport.value = null;
  cnLastFullResultCritKey.value = '';
  clearCnEditOverlay();
  cnFullReportError.value = '';
  timelineDurationMs.value = normalizeWorkbenchTimelineDuration(
    draft.durationMs
  );
  const planning = normalizeCnPlanning(draft.cnPlanning);
  teamSlots.value = planning.mode === CN_PLANNING_MODE ? normalizeCnPlanningTeamSlots(draft.teamSlots, planning) : normalizeWorkbenchTeamSlots(draft.teamSlots, draft.selection);
  selection.value = planning.mode === CN_PLANNING_MODE ? normalizeCnPlanningSelection(draft.selection, teamSlots.value, planning) : normalizeWorkbenchSelection(draft.selection, teamSlots.value);
  applyWorkbenchConfigurationState(
    reconcileWorkbenchConfigurationState({
      configurationLibrary: configurationLibrary.value,
      configurationSelection: draft.configurationSelection,
      selection: selection.value,
      actorConfigs: draft.actorConfigs,
      enemyConfig: draft.enemyConfig,
      syncSelectedValues: false,
    })
  );
  mechanicsProfileSelection.value = normalizeWorkbenchMechanicsProfileSelection(
    draft.mechanicsProfileSelection
  );
  segmentSplitOptions.value = normalizeWorkbenchSegmentSplitOptions(
    draft.segmentSplitOptions
  );
  cnPlanning.value = normalizeCnPlanning(draft.cnPlanning);
  actionDrafts.value = planning.mode === CN_PLANNING_MODE ? normalizeCnPlanningActionDrafts(draft.actionDrafts) : normalizeWorkbenchActionDrafts(draft.actionDrafts, selection.value, teamSlots.value);
  actionRelations.value = normalizeWorkbenchActionRelations(
    draft.actionRelations,
    actionDrafts.value
  );
  cycleBoundaries.value = normalizeWorkbenchCycleBoundaries(
    draft.cycleBoundaries,
    timelineDurationMs.value
  );
  initialRuntimeState.value = cloneWorkbenchHistoryValue(
    draft.initialRuntimeState
  );
  combatScenario.value = normalizeCombatScenario(draft.combatScenario);
  projectIdentity.value = cloneWorkbenchHistoryValue(draft.projectIdentity);
  projectTransport.value = cloneWorkbenchHistoryValue(draft.projectTransport);
  runtimeSampleCaptures.value = normalizeWorkbenchRuntimeSampleCaptures(
    draft.runtimeSampleCaptures
  );
  const validDraftSelectedId = actionDrafts.value.some(
    action => action.id === draft.selectedActionId
  )
    ? draft.selectedActionId
    : '';
  const initialSelectedId = planning.mode === CN_PLANNING_MODE ? '' : validDraftSelectedId;
  setWorkbenchActionSelection(
    initialSelectedId ? [initialSelectedId] : [],
    initialSelectedId,
    { anchorActionId: initialSelectedId }
  );
  syncActionLibraryCharacterIdFromDraft(
    actionDrafts.value.find(action => action.id === initialSelectedId)
  );
  clearActionEditSource();
  clearActionEditFocus();
}

function applyWorkbenchConfigurationState(state) {
  configurationLibrary.value = cloneWorkbenchHistoryValue(
    state.configurationLibrary
  );
  configurationSelection.value = cloneWorkbenchHistoryValue(
    state.configurationSelection
  );
  actorConfigs.value = normalizeWorkbenchActorConfigs(
    state.actorConfigs,
    selection.value,
    teamSlots.value
  );
  enemyConfig.value = normalizeWorkbenchEnemyConfig(state.enemyConfig);
}

function clearWorkbenchProjectTransientState() {
  pauseTimelinePlayback();
  clearCnPlanningActionNotice();
  cnFocusItem.value = null;
  cnHitOriginGraphSession.value = null;
  cnReportRevisionEpoch.value += 1;
  cnLastFullResultReport.value = null;
  cnLastFullResultCritKey.value = '';
  clearCnEditOverlay();
  cnFullReportError.value = '';
  if (isCnPlanning.value) {
    setWorkbenchActionSelection([], '', { anchorActionId: '' });
  }
  lastActionPlacementProposal.value = null;
  clearActionPlacementPreview();
  selectedStateCurvePointId.value = '';
  timelineCursorFrameIndex.value = 0;
  timelinePlaybackRate.value = 1;
  timelinePlaybackRangeMode.value = 'axis';
  stateCurveFocusMode.value = 'all';
  stateCurveLayerFilters.value = { ...DEFAULT_STATE_CURVE_LAYER_FILTERS };
  stateCurveTrackFilters.value = {};
  calculatorDiagnosticScope.value = '';
  calculatorDiagnosticFocus.value = { scope: '', sequence: 0 };
  runtimeLogFocus.value = { source: '', statePointId: '', sequence: 0 };
  workbenchFlowDispatchState.value = createEmptyWorkbenchFlowDispatchState();
  selectedActionRelationId.value = '';
  selectedActionEffectRelationId.value = '';
  selectedCycleBoundaryId.value = '';
  selectedCycleSectionId.value = '';
  selectedEffectIntervalId.value = '';
  selectedEffectEventId.value = '';
  boxSelectionMode.value = false;
  actionClipboard.value = null;
  closeActionContextMenu();
}

function markDraftDirty({preserveCnAppendQueue=false}={}) {
  if(!preserveCnAppendQueue)cancelCnPlanningAppends();
  cnPendingInitialFullCalc.value = false;
  if (isCnPlanning.value) {
    if (cnCalculationRunning.value) cancelCnCalculation();
    else cancelCnQuietCalculation({ terminateActive: cnStaticFirstPlanning.value });
  }
  invalidateMachineAxisCanonicalRun();
  projectShareUrl.value = '';
  draftStatus.value = '有未保存改动';
}

function invalidateMachineAxisCanonicalRun() {
  if (!machineAxisImportSession.value?.canonicalRun) return;
  machineAxisImportSession.value = {
    ...machineAxisImportSession.value,
    canonicalCompilation: null,
    canonicalRun: null,
  };
}

function recordWorkbenchHistorySnapshot({ includeCnScoreView = false } = {}) {
  const snapshot = createWorkbenchHistorySnapshot(includeCnScoreView);
  const previousSnapshot =
    undoHistoryStack.value[undoHistoryStack.value.length - 1] ?? null;
  if (areWorkbenchHistorySnapshotsEqual(previousSnapshot, snapshot)) {
    return;
  }
  undoHistoryStack.value = [
    ...undoHistoryStack.value.slice(1 - WORKBENCH_HISTORY_LIMIT),
    snapshot,
  ];
  redoHistoryStack.value = [];
}

function undoWorkbenchEdit() {
  if (!undoHistoryStack.value.length) {
    return;
  }
  cnGestureEpoch.value += 1;
  clearCnDragLiveProjection();
  const previousSnapshot =
    undoHistoryStack.value[undoHistoryStack.value.length - 1];
  const currentSnapshot = createWorkbenchHistorySnapshot(Boolean(previousSnapshot.cnScoreView));
  undoHistoryStack.value = undoHistoryStack.value.slice(0, -1);
  redoHistoryStack.value = [
    ...redoHistoryStack.value.slice(1 - WORKBENCH_HISTORY_LIMIT),
    currentSnapshot,
  ];
  applyWorkbenchHistorySnapshot(previousSnapshot, '已撤销编辑');
}

function redoWorkbenchEdit() {
  if (!redoHistoryStack.value.length) {
    return;
  }
  cnGestureEpoch.value += 1;
  clearCnDragLiveProjection();
  const nextSnapshot =
    redoHistoryStack.value[redoHistoryStack.value.length - 1];
  const currentSnapshot = createWorkbenchHistorySnapshot(Boolean(nextSnapshot.cnScoreView));
  redoHistoryStack.value = redoHistoryStack.value.slice(0, -1);
  undoHistoryStack.value = [
    ...undoHistoryStack.value.slice(1 - WORKBENCH_HISTORY_LIMIT),
    currentSnapshot,
  ];
  applyWorkbenchHistorySnapshot(nextSnapshot, '已重做编辑');
}

function handleWorkbenchKeyboardShortcut(event) {
  if (cnHitOriginGraphSession.value) {
    // Mounted graph dialog handles Escape in capture (pan -> filter -> dialog).
    // Guard lazy-mount window and prevent any workbench shortcut from leaking through.
    if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) {
      event.preventDefault();
      closeCnHitOriginGraph();
    }
    return;
  }
  if (cnAutoSearchSession.value) {
    // The mounted dialog handles Escape in capture. Cover the lazy mount here.
    if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) {
      event.preventDefault();
      cnAutoSearchSession.value = null;
    }
    return;
  }
  if(event.key==='Escape'&&actionLibraryEntryPointerState?.active){event.preventDefault();cancelActionLibraryEntryPointerDrag();return;}
  if(cnActiveCombatReport.value) {
    if(event.key==='Escape') {event.preventDefault();closeCnCombatReport();}
    return;
  }
  if (
    !workbenchRoot.value?.isConnected ||
    event.defaultPrevented || event.isComposing
  ) {
    return;
  }

  const key = String(event.key ?? '').toLowerCase();
  const editable = isWorkbenchKeyboardShortcutTargetEditable(event.target);
  if (cnCompactWorkbench.value && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && key === 's') {
    if (presetDialogVisible.value || comparisonDialogVisible.value || analysisReportDialogVisible.value ||
        event.target?.closest?.('[role="dialog"], dialog')) return;
    event.preventDefault();
    if (event.repeat) return;
    // Native number fields commit on change. Save the value that is currently on screen.
    if (editable && event.target === document.activeElement && workbenchRoot.value.contains(event.target)) {
      event.target.blur();
      if (event.target.isConnected) event.target.focus({preventScroll: true});
    }
    saveDraft();
    return;
  }
  if (cnCompactWorkbench.value && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && key === 'enter') {
    if (cnRecoveredReplay.value || presetDialogVisible.value || comparisonDialogVisible.value || analysisReportDialogVisible.value ||
        event.target?.closest?.('[role="dialog"], dialog')) return;
    event.preventDefault();
    if (event.repeat) return;
    void runCnPlanningCalculation({ openReport: false });
    return;
  }
  if (editable) return;

  if (key === 'escape') {
    if (cnTeamBonusOpen.value) {
      event.preventDefault();
      closeCnTeamBonus();
      return;
    }
    if (document.querySelector('[data-testid="cn-pet-gene-picker"]') || cnDirectLoadoutModal.value.open) return;
    if (cnInspectorMode.value && !cnMovePreview.value?.active) {
      event.preventDefault();
      closeCnInspector();
      return;
    }
    if (sideInspectorVisible.value) {
      event.preventDefault();
      dismissSideInspector();
    }
    return;
  }

  if (handleRuntimeNavigationKeyboardShortcut(event)) {
    return;
  }

  if (!(event.ctrlKey || event.metaKey) && !event.altKey) {
    if (['delete', 'backspace'].includes(key)) {
      event.preventDefault();
      if (selectedCycleBoundaryId.value) {
        deleteCycleBoundary(selectedCycleBoundaryId.value);
      } else if (selectedActionRelationId.value) {
        deleteActionRelation(selectedActionRelationId.value);
      } else if (selectedActionEffectRelationId.value) {
        return;
      } else {
        deleteSelectedActions();
      }
      return;
    }
    if (['arrowleft', 'arrowright'].includes(key)) {
      event.preventDefault();
      shiftSelectedActions({
        offsetMs:
          (key === 'arrowleft' ? -1 : 1) * (isCnPlanning.value ? CN_PLANNING_INPUT_STEP_MS*(event.shiftKey?4:1) : frameToMs(event.shiftKey ? 4 : 1)),
      });
      return;
    }
  }

  if (!(event.ctrlKey || event.metaKey) || event.altKey) {
    return;
  }

  if (key === 'z') {
    event.preventDefault();
    if (event.shiftKey) {
      redoWorkbenchEdit();
    } else {
      undoWorkbenchEdit();
    }
    return;
  }

  if (key === 'y') {
    event.preventDefault();
    redoWorkbenchEdit();
    return;
  }

  if (key === 'b' && !event.shiftKey) {
    event.preventDefault();
    toggleBoxSelectionMode();
    return;
  }

  if (key === 'c') {
    event.preventDefault();
    copySelectedActions();
    return;
  }

  if (key === 'v') {
    event.preventDefault();
    pasteSelectedActions();
    return;
  }

  if (key === 'd' && !event.shiftKey) {
    event.preventDefault();
    copySelectedActionFromShortcut();
  }
}

function handleRuntimeNavigationKeyboardShortcut(event) {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return false;
  }

  const key = String(event.key ?? '');
  if (!['ArrowLeft', 'ArrowRight'].includes(key)) {
    return false;
  }

  const runtimeNavigation = workbenchFlowModel.value.runtimeNavigation ?? {};
  if (!runtimeNavigation.count) {
    return false;
  }

  event.preventDefault();
  event.stopPropagation?.();

  const targetPoint =
    key === 'ArrowLeft' ? runtimeNavigation.previous : runtimeNavigation.next;
  if (!targetPoint?.statePointId) {
    return true;
  }

  dispatchWorkbenchFlowAction(
    mainFlowCommandSurface.value.createRuntimeStatePointFlowAction({
      source: WORKBENCH_RUNTIME_NAVIGATION_SHORTCUT_SOURCE,
      detail: targetPoint,
      enabled: true,
    })
  );
  return true;
}

function copySelectedActionFromShortcut() {
  if (cnCompactWorkbench.value) {
    duplicateCnPlanningActions(selectedActionIds.value);
    return;
  }
  if (!selectedActionId.value) {
    return;
  }
  copyAction(selectedActionId.value);
}

function isWorkbenchKeyboardShortcutTargetEditable(target) {
  const element =
    target?.nodeType === Node.ELEMENT_NODE
      ? target
      : (target?.parentElement ?? null);
  const tagName = String(element?.tagName ?? '').toLowerCase();
  return Boolean(
    ['input', 'textarea', 'select'].includes(tagName) ||
    element?.isContentEditable ||
    element?.closest?.('[contenteditable="true"], [role="textbox"]')
  );
}

function createWorkbenchHistorySnapshot(includeCnScoreView = false) {
  const draftSnapshot = createWorkbenchDraftSnapshot(
    {
      durationMs: timelineDurationMs.value,
      selection: selection.value,
      teamSlots: teamSlots.value,
      actorConfigs: actorConfigs.value,
      enemyConfig: enemyConfig.value,
      configurationLibrary: configurationLibrary.value,
      configurationSelection: configurationSelection.value,
      mechanicsProfileSelection: mechanicsProfileSelection.value,
      segmentSplitOptions: segmentSplitOptions.value,
      cnPlanning: cnPlanning.value,
      actionDrafts: actionDrafts.value,
      actionRelations: actionRelations.value,
      cycleBoundaries: cycleBoundaries.value,
      initialRuntimeState: initialRuntimeState.value,
      combatScenario: combatScenario.value,
      projectIdentity: projectIdentity.value,
      projectTransport: projectTransport.value,
      runtimeSampleCaptures: runtimeSampleCaptures.value,
      selectedActionId: selectedActionId.value,
    },
    null
  );
  return cloneWorkbenchHistoryValue({
    durationMs: draftSnapshot.durationMs,
    selection: draftSnapshot.selection,
    teamSlots: draftSnapshot.teamSlots,
    actorConfigs: draftSnapshot.actorConfigs,
    enemyConfig: draftSnapshot.enemyConfig,
    configurationLibrary: draftSnapshot.configurationLibrary,
    configurationSelection: draftSnapshot.configurationSelection,
    mechanicsProfileSelection: draftSnapshot.mechanicsProfileSelection,
    segmentSplitOptions: draftSnapshot.segmentSplitOptions,
    cnPlanning: draftSnapshot.cnPlanning,
    actionDrafts: draftSnapshot.actionDrafts,
    actionRelations: draftSnapshot.actionRelations,
    cycleBoundaries: draftSnapshot.cycleBoundaries,
    initialRuntimeState: draftSnapshot.initialRuntimeState,
    combatScenario: draftSnapshot.combatScenario,
    projectIdentity: draftSnapshot.projectIdentity,
    projectTransport: draftSnapshot.projectTransport,
    runtimeSampleCaptures: draftSnapshot.runtimeSampleCaptures,
    selectedActionId: draftSnapshot.selectedActionId,
    ...(includeCnScoreView ? { cnScoreView: { windowMs: cnScoreWindowMs.value, basis: cnClockBasis.value } } : {}),
    selectedActionIds: selectedActionIds.value,
    actionSelectionAnchorId: actionSelectionAnchorId.value,
    selectedActionRelationId: selectedActionRelationId.value,
    selectedActionEffectRelationId: selectedActionEffectRelationId.value,
    selectedCycleBoundaryId: selectedCycleBoundaryId.value,
    selectedCycleSectionId: selectedCycleSectionId.value,
    boxSelectionMode: boxSelectionMode.value,
    selectedStateCurvePointId: selectedStateCurvePointId.value,
    stateCurveFocusMode: stateCurveFocusMode.value,
    stateCurveLayerFilters: stateCurveLayerFilters.value,
    stateCurveTrackFilters: stateCurveTrackFilters.value,
    calculatorDiagnosticScope: calculatorDiagnosticScope.value,
    runtimeLogFocus: runtimeLogFocus.value,
    actionLibraryCharacterId: actionLibraryCharacterId.value,
    actionEditSource: actionEditSource.value,
    actionEditFocus: actionEditFocus.value,
    workbenchFlowDispatchState: workbenchFlowDispatchState.value,
  });
}

function applyWorkbenchHistorySnapshot(snapshot, status) {
  if (!snapshot) {
    return;
  }
  cancelCnPlanningAppends();
  // Only a history entry that changed the score view restores those controls.
  if (snapshot.cnScoreView) {
    cnScoreWindowMs.value = snapshot.cnScoreView.windowMs;
    cnClockBasis.value = snapshot.cnScoreView.basis;
  }
  timelineDurationMs.value = normalizeWorkbenchTimelineDuration(
    snapshot.durationMs
  );
  const planning = normalizeCnPlanning(snapshot.cnPlanning);
  teamSlots.value = planning.mode === CN_PLANNING_MODE ? normalizeCnPlanningTeamSlots(snapshot.teamSlots, planning) : normalizeWorkbenchTeamSlots(snapshot.teamSlots, snapshot.selection);
  selection.value = planning.mode === CN_PLANNING_MODE ? normalizeCnPlanningSelection(snapshot.selection, teamSlots.value, planning) : normalizeWorkbenchSelection(snapshot.selection, teamSlots.value);
  applyWorkbenchConfigurationState(
    reconcileWorkbenchConfigurationState({
      configurationLibrary: snapshot.configurationLibrary,
      configurationSelection: snapshot.configurationSelection,
      selection: selection.value,
      actorConfigs: snapshot.actorConfigs,
      enemyConfig: snapshot.enemyConfig,
      syncSelectedValues: false,
    })
  );
  mechanicsProfileSelection.value = normalizeWorkbenchMechanicsProfileSelection(
    snapshot.mechanicsProfileSelection
  );
  segmentSplitOptions.value = normalizeWorkbenchSegmentSplitOptions(
    snapshot.segmentSplitOptions
  );
  cnPlanning.value = normalizeCnPlanning(snapshot.cnPlanning);
  actionDrafts.value = planning.mode === CN_PLANNING_MODE ? normalizeCnPlanningActionDrafts(snapshot.actionDrafts) : normalizeWorkbenchActionDrafts(snapshot.actionDrafts, selection.value, teamSlots.value);
  actionRelations.value = normalizeWorkbenchActionRelations(
    snapshot.actionRelations,
    actionDrafts.value
  );
  cycleBoundaries.value = normalizeWorkbenchCycleBoundaries(
    snapshot.cycleBoundaries,
    timelineDurationMs.value
  );
  initialRuntimeState.value = cloneWorkbenchHistoryValue(
    snapshot.initialRuntimeState
  );
  combatScenario.value = normalizeCombatScenario(snapshot.combatScenario);
  projectIdentity.value = cloneWorkbenchHistoryValue(snapshot.projectIdentity);
  projectTransport.value = cloneWorkbenchHistoryValue(
    snapshot.projectTransport
  );
  runtimeSampleCaptures.value = normalizeWorkbenchRuntimeSampleCaptures(
    snapshot.runtimeSampleCaptures
  );
  const restoredActionSelection = normalizeWorkbenchActionSelection(
    actionDrafts.value,
    snapshot.selectedActionIds ?? [snapshot.selectedActionId],
    snapshot.selectedActionId
  );
  setWorkbenchActionSelection(
    restoredActionSelection.selectedActionIds,
    restoredActionSelection.primaryActionId,
    {
      anchorActionId: restoredActionSelection.selectedActionIds.includes(
        snapshot.actionSelectionAnchorId
      )
        ? snapshot.actionSelectionAnchorId
        : restoredActionSelection.primaryActionId,
    }
  );
  selectedActionRelationId.value = actionRelations.value.some(
    relation => relation.id === snapshot.selectedActionRelationId
  )
    ? snapshot.selectedActionRelationId
    : '';
  selectedActionEffectRelationId.value =
    !isCnPlanning.value && runtimeOutputs.value.actionEffectRelationGraph.edges.some(
      edge => edge.edgeId === snapshot.selectedActionEffectRelationId
    )
      ? snapshot.selectedActionEffectRelationId
      : '';
  selectedCycleBoundaryId.value = cycleBoundaries.value.some(
    boundary => boundary.id === snapshot.selectedCycleBoundaryId
  )
    ? snapshot.selectedCycleBoundaryId
    : '';
  selectedCycleSectionId.value = cycleSectionProjection.value.sections.some(
    section => section.sectionId === snapshot.selectedCycleSectionId
  )
    ? snapshot.selectedCycleSectionId
    : (cycleSectionProjection.value.sections[0]?.sectionId ?? '');
  boxSelectionMode.value = Boolean(snapshot.boxSelectionMode);
  selectedStateCurvePointId.value = snapshot.selectedStateCurvePointId ?? '';
  stateCurveFocusMode.value = snapshot.stateCurveFocusMode || 'all';
  stateCurveLayerFilters.value = {
    ...DEFAULT_STATE_CURVE_LAYER_FILTERS,
    ...(snapshot.stateCurveLayerFilters ?? {}),
  };
  stateCurveTrackFilters.value = { ...(snapshot.stateCurveTrackFilters ?? {}) };
  calculatorDiagnosticScope.value = snapshot.calculatorDiagnosticScope ?? '';
  runtimeLogFocus.value = {
    source: '',
    statePointId: '',
    sequence: 0,
    ...(snapshot.runtimeLogFocus ?? {}),
  };
  actionEditSource.value =
    cloneWorkbenchHistoryValue(snapshot.actionEditSource) ??
    createEmptyWorkbenchActionEditSource();
  actionEditFocus.value =
    cloneWorkbenchHistoryValue(snapshot.actionEditFocus) ??
    createEmptyWorkbenchActionEditFocus();
  workbenchFlowDispatchState.value =
    cloneWorkbenchHistoryValue(snapshot.workbenchFlowDispatchState) ??
    createEmptyWorkbenchFlowDispatchState();
  actionLibraryCharacterId.value =
    snapshot.actionLibraryCharacterId ?? selection.value.characterId;
  syncActionLibraryCharacterIdFromDraft(
    actionDrafts.value.find(action => action.id === selectedActionId.value)
  );
  projectShareUrl.value = '';
  draftStatus.value = status;
  if (snapshot.cnScoreView && !cnRecoveredReplay.value && typeof Worker === 'function') {
    cancelCnCalculation();
    if (actionDrafts.value.length && cnPlanningCalculationSupport.value.supported) {
      void runCnPlanningCalculation({ openReport: false });
    }
  }
}

function areWorkbenchHistorySnapshotsEqual(left, right) {
  if (!left || !right) {
    return false;
  }
  return JSON.stringify(left) === JSON.stringify(right);
}

function cloneWorkbenchHistoryValue(value) {
  if (value == null) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function createEmptyWorkbenchFlowDispatchState(sequence = 0) {
  return {
    sequence,
    handled: false,
    kind: '',
    source: '',
    handlerKey: '',
    reason: '',
    actionId: '',
    statePointId: '',
  };
}

function createWorkbenchFlowDispatchState({ result, previousState } = {}) {
  const action = result?.action ?? {};
  return {
    sequence: (previousState?.sequence ?? 0) + 1,
    handled: Boolean(result?.handled),
    kind: result?.kind ?? action.kind ?? '',
    source: result?.source ?? action.source ?? '',
    handlerKey: result?.handlerKey ?? '',
    reason: result?.reason ?? '',
    actionId: action.actionId ?? '',
    statePointId: action.statePointId ?? '',
  };
}

function clearActionEditSource() {
  actionEditSource.value = createEmptyWorkbenchActionEditSource(
    actionEditSource.value.sequence + 1
  );
}

function clearActionEditFocus() {
  actionEditFocus.value = createEmptyWorkbenchActionEditFocus(
    actionEditFocus.value.sequence + 1
  );
}

function recordActionEditSource(
  actionId,
  patch = {},
  { previousAction = null, nextAction = null, focus = null } = {}
) {
  const nextSource = createWorkbenchActionEditSource({
    actionId,
    patch,
    previousAction,
    nextAction,
    previousSource: actionEditSource.value,
    focus: focus ?? actionEditFocus.value,
    resolveSkillName: resolveActionEditSkillName,
    resolveCharacterName: resolveActionEditCharacterName,
  });
  if (!nextSource) {
    return;
  }

  actionEditSource.value = nextSource;
}

function captureActionEditSourceFocus(actionId) {
  if (isRuntimeActionEditFocusForAction(actionEditFocus.value, actionId)) {
    return actionEditFocus.value;
  }

  const detail = runtimeSelectedDetail.value;
  if (!actionId || detail?.actionId !== actionId || !detail?.statePointId) {
    return actionEditFocus.value;
  }

  return {
    ...createEmptyWorkbenchActionEditFocus(actionEditFocus.value.sequence),
    actionId,
    fieldKey: 'startMs',
    label: '结果定位',
    changeSummary: [detail.frameLabel, detail.trackLabel || detail.trackKey]
      .filter(Boolean)
      .join(' · '),
    editOrigin: 'runtime-focus',
    focusSource: runtimeFocusSource.value || 'runtime-result',
    originStatePointId: detail.statePointId,
    originTrackKey: detail.trackKey ?? '',
    originTrackLabel: detail.trackLabel ?? '',
    originFrameLabel: detail.frameLabel ?? '',
  };
}

function isRuntimeActionEditFocusForAction(focus, actionId) {
  return Boolean(
    actionId &&
    focus?.actionId === actionId &&
    focus.editOrigin === 'runtime-focus'
  );
}

function resolveActionEditSkillName(skillId) {
  return findSkillById(skillId)?.name ?? String(skillId);
}

function resolveActionEditCharacterName(characterId) {
  return (
    scenario.value.actors.find(
      actor => Number(actor.characterId) === Number(characterId)
    )?.name ??
    workbenchSeed.gameData.characters.find(
      character => Number(character.id) === Number(characterId)
    )?.name ??
    String(characterId)
  );
}

function findActionDraftById(actionId) {
  return actionDrafts.value.find(action => action.id === actionId) ?? null;
}

function findScenarioActionById(actionId) {
  return scenario.value.actions.find(action => action.id === actionId) ?? null;
}

function selectAction(actionRequest, { syncRuntimeResult = true, updateCnFocus = true } = {}) {
  dismissedSideInspectorKey.value = '';
  selectedActionRelationId.value = '';
  selectedActionEffectRelationId.value = '';
  selectedCycleBoundaryId.value = '';
  selectedEffectIntervalId.value = '';
  selectedEffectEventId.value = '';
  const request =
    actionRequest && typeof actionRequest === 'object'
      ? actionRequest
      : { actionId: actionRequest, mode: 'replace' };
  const actionId = String(request.actionId ?? '');
  if(isCnPlanning.value){
    const fragment=cnPlanningActions.value.find(action=>action.id===actionId&&action.sourceTriggeredFragment);
    if(fragment?.sourceInputActionId){
      const result = selectAction({...request,actionId:fragment.sourceInputActionId},{syncRuntimeResult,updateCnFocus:false});
      if(updateCnFocus) cnFocusItem.value = { kind: 'action', id: fragment.id, data: fragment };
      return result;
    }
    if(fragment){
      selectedActionIds.value = [fragment.id];
      selectedActionId.value = fragment.id;
      actionSelectionAnchorId.value = fragment.id;
      if (updateCnFocus) cnFocusItem.value = { kind: 'action', id: fragment.id, data: fragment };
      return;
    }
  }
  const draftAction = findActionDraftById(actionId);
  const scenarioAction = findScenarioActionById(actionId);
  if (!draftAction && !isSwitchTriggeredDerivedAction(scenarioAction)) {
    return;
  }
  if (!draftAction) {
    selectedActionIds.value = [actionId];
    selectedActionId.value = actionId;
    actionSelectionAnchorId.value = actionId;
    if (!isCnPlanning.value) {
      selectTimelineFrame({
        timeMs: scenarioAction.startMs,
        source: 'derived-action-selection',
      });
    }
    if (scenarioAction.actor?.characterId) {
      setActionLibraryCharacterId(scenarioAction.actor.characterId);
    }
    if (updateCnFocus && isCnPlanning.value) {
      cnFocusItem.value = { kind: 'action', id: actionId, data: scenarioAction };
    }
    if (syncRuntimeResult && shouldSyncRuntimeResultOnActionSelect()) {
      syncRuntimeResultForSelectedAction(actionId);
    }
    return;
  }

  const mode = request.mode ?? 'replace';
  let nextActionIds = [actionId];
  if (mode === 'range') {
    nextActionIds = createWorkbenchActionSelectionRange(
      isCnPlanning.value?[...actionDrafts.value].sort((a,b)=>a.startMs-b.startMs):actionDrafts.value,
      actionSelectionAnchorId.value,
      actionId
    );
  } else if (mode === 'toggle') {
    const selectedActionIdSet = new Set(selectedActionIds.value);
    if (selectedActionIdSet.has(actionId) && selectedActionIdSet.size > 1) {
      selectedActionIdSet.delete(actionId);
    } else {
      selectedActionIdSet.add(actionId);
    }
    nextActionIds = [...selectedActionIdSet];
  }

  const normalized = setWorkbenchActionSelection(nextActionIds, actionId, {
    anchorActionId: mode === 'range' ? actionSelectionAnchorId.value : actionId,
  });
  const draft = findActionDraftById(normalized.primaryActionId);
  if (!isCnPlanning.value) {
    selectTimelineFrame({
      timeMs: draft?.startMs,
      source: 'action-selection',
    });
  }
  syncActionLibraryCharacterIdFromDraft(draft);
  if (updateCnFocus && isCnPlanning.value && normalized.primaryActionId) {
    const projected = cnPlanningActions.value.find(a => a.id === normalized.primaryActionId) ?? draft;
    cnFocusItem.value = { kind: 'action', id: normalized.primaryActionId, data: projected };
  }
  if (syncRuntimeResult && shouldSyncRuntimeResultOnActionSelect()) {
    syncRuntimeResultForSelectedAction(normalized.primaryActionId);
  }
}

function selectActionGroup({
  actionIds = [],
  primaryActionId = actionIds[actionIds.length - 1] ?? '',
  mode = 'replace',
} = {}) {
  const requestedActionIds =
    mode === 'append'
      ? [...new Set([...selectedActionIds.value, ...actionIds])]
      : actionIds;
  const normalized = setWorkbenchActionSelection(
    requestedActionIds,
    primaryActionId,
    { anchorActionId: primaryActionId }
  );
  selectedActionRelationId.value = '';
  selectedActionEffectRelationId.value = '';
  const draft = findActionDraftById(normalized.primaryActionId);
  if (!isCnPlanning.value) {
    selectTimelineFrame({
      timeMs: draft?.startMs,
      source: 'action-group-selection',
    });
  }
  syncActionLibraryCharacterIdFromDraft(draft);
  if (shouldSyncRuntimeResultOnActionSelect()) {
    syncRuntimeResultForSelectedAction(normalized.primaryActionId);
  }
  return normalized;
}

function createRelationsForSelectedActions({
  actionIds = selectedActionIds.value,
} = {}) {
  const result = createWorkbenchActionRelationChain(
    actionRelations.value,
    actionDrafts.value,
    actionIds,
    usedRelationIds =>
      createNextWorkbenchActionRelationIdFromUsedIds(usedRelationIds)
  );
  if (result.createdRelations.length === 0) {
    return false;
  }

  recordWorkbenchHistorySnapshot();
  actionRelations.value = result.relations;
  selectedActionRelationId.value =
    result.createdRelations[result.createdRelations.length - 1].id;
  markDraftDirty();
  return true;
}

function selectActionRelation(relationRequest) {
  const relationId =
    typeof relationRequest === 'object'
      ? relationRequest?.relationId
      : relationRequest;
  const relation = actionRelations.value.find(item => item.id === relationId);
  if (!relation) {
    return false;
  }

  selectedActionRelationId.value = relation.id;
  selectedActionEffectRelationId.value = '';
  selectedCycleBoundaryId.value = '';
  selectedEffectIntervalId.value = '';
  selectedEffectEventId.value = '';
  boxSelectionMode.value = false;
  setWorkbenchActionSelection(
    [relation.fromActionId, relation.toActionId],
    relation.toActionId,
    { anchorActionId: relation.fromActionId }
  );
  syncActionLibraryCharacterIdFromDraft(
    findActionDraftById(relation.toActionId)
  );
  return true;
}

function selectActionEffectRelation(relationRequest) {
  const relationId =
    typeof relationRequest === 'object'
      ? relationRequest?.relationId
      : relationRequest;
  const relation = runtimeOutputs.value.actionEffectRelationGraph.edges.find(
    edge => edge.edgeId === relationId
  );
  if (!relation || relation.kind === 'sequence') {
    return false;
  }

  selectedActionRelationId.value = '';
  selectedCycleBoundaryId.value = '';
  boxSelectionMode.value = false;

  const interval = effectIntervalProjection.value.intervals.find(item =>
    item.lifecycleEventIds.includes(relation.runtimeEventId)
  );

  const actionId = relation.commandActionId;
  if (actionId && findActionDraftById(actionId)) {
    setWorkbenchActionSelection([actionId], actionId, {
      anchorActionId: actionId,
    });
    syncActionLibraryCharacterIdFromDraft(findActionDraftById(actionId));
  }
  selectTimelineFrame({
    timeMs: relation.targetTimeMs,
    source: 'action-effect-relation',
  });
  selectedEffectIntervalId.value = interval?.intervalId ?? '';
  selectedEffectEventId.value = relation.runtimeEventId ?? '';
  selectedActionEffectRelationId.value = relation.edgeId;
  runtimeReviewActiveTab.value = 'effect';
  return true;
}

function selectEffectInterval({
  intervalId = '',
  eventId = '',
  actionId = '',
  timeMs = null,
} = {}) {
  const interval = effectIntervalProjection.value.intervals.find(
    item => item.intervalId === intervalId
  );
  if (!interval) {
    return false;
  }
  selectedActionRelationId.value = '';
  selectedActionEffectRelationId.value = '';
  selectedCycleBoundaryId.value = '';
  boxSelectionMode.value = false;
  dismissedSideInspectorKey.value = '';
  const sourceActionId = actionId || interval.sourceActionId || '';
  if (sourceActionId) {
    selectAction(sourceActionId, { syncRuntimeResult: false });
  }
  selectTimelineFrame({
    timeMs: timeMs ?? interval.endMs,
    source: 'effect-interval',
  });
  selectedEffectIntervalId.value = interval.intervalId;
  selectedEffectEventId.value = interval.lifecycleEventIds.includes(eventId)
    ? eventId
    : interval.selectionEventId;
  runtimeReviewActiveTab.value = 'effect';
  return true;
}

function selectEffectEvent(eventId) {
  const interval = effectIntervalProjection.value.intervals.find(item =>
    item.lifecycleEventIds.includes(eventId)
  );
  if (!interval) {
    selectedEffectEventId.value = '';
    return false;
  }
  const event = interval.lifecycleEvents.find(item => item.eventId === eventId);
  const sourceActionId = event?.actionId || interval.sourceActionId || '';
  if (sourceActionId) {
    selectAction(sourceActionId, { syncRuntimeResult: false });
  }
  selectedEffectIntervalId.value = interval.intervalId;
  selectedEffectEventId.value = eventId;
  selectedActionRelationId.value = '';
  selectedActionEffectRelationId.value = '';
  selectedCycleBoundaryId.value = '';
  dismissedSideInspectorKey.value = '';
  runtimeReviewActiveTab.value = 'effect';
  selectTimelineFrame({
    timeMs: event?.timeMs ?? interval.endMs,
    source: 'effect-lifecycle-event',
  });
  return true;
}

function addCycleBoundary(timeMs) {
  const result = addWorkbenchCycleBoundary(
    cycleBoundaries.value,
    timeMs,
    scenario.value.time.durationMs
  );
  if (!result.createdBoundary) {
    return false;
  }
  recordWorkbenchHistorySnapshot();
  cycleBoundaries.value = result.boundaries;
  selectCycleBoundary(result.createdBoundary.id);
  markDraftDirty();
  return true;
}

function updateCycleBoundary({ boundaryId = '', timeMs = 0 } = {}) {
  const nextBoundaries = updateWorkbenchCycleBoundary(
    cycleBoundaries.value,
    boundaryId,
    timeMs,
    scenario.value.time.durationMs
  );
  if (
    JSON.stringify(nextBoundaries) === JSON.stringify(cycleBoundaries.value)
  ) {
    return false;
  }
  recordWorkbenchHistorySnapshot();
  cycleBoundaries.value = nextBoundaries;
  selectCycleBoundary(boundaryId);
  markDraftDirty();
  return true;
}

function deleteCycleBoundary(boundaryId = selectedCycleBoundaryId.value) {
  if (!cycleBoundaries.value.some(boundary => boundary.id === boundaryId)) {
    return false;
  }
  recordWorkbenchHistorySnapshot();
  cycleBoundaries.value = cycleBoundaries.value.filter(
    boundary => boundary.id !== boundaryId
  );
  if (!cycleBoundaries.value.length) {
    updateTimelinePlaybackRangeMode('axis');
  }
  selectedCycleBoundaryId.value = '';
  selectedCycleSectionId.value =
    cycleSectionProjection.value.sections[0]?.sectionId ?? '';
  markDraftDirty();
  return true;
}

function selectCycleBoundary(boundaryId) {
  if (!cycleBoundaries.value.some(boundary => boundary.id === boundaryId)) {
    return false;
  }
  selectedCycleBoundaryId.value = boundaryId;
  selectedActionRelationId.value = '';
  selectedEffectIntervalId.value = '';
  selectedEffectEventId.value = '';
  boxSelectionMode.value = false;
  selectedCycleSectionId.value =
    cycleSectionProjection.value.sections.find(
      section => section.startBoundaryId === boundaryId
    )?.sectionId ??
    cycleSectionProjection.value.sections.find(
      section => section.endBoundaryId === boundaryId
    )?.sectionId ??
    '';
  return true;
}

function selectCycleSection(sectionId) {
  const section = cycleSectionProjection.value.sections.find(
    item => item.sectionId === sectionId
  );
  if (!section) {
    return false;
  }
  selectedCycleSectionId.value = section.sectionId;
  if (timelinePlaybackRangeMode.value === 'section') {
    pauseTimelinePlayback();
    selectTimelineFrame({
      frameIndex: msToFrame(section.startMs),
      source: 'timeline-playback-range',
    });
  }
  return true;
}

function selectContributionWindow(windowId) {
  if (windowId === 'full-axis') {
    selectedCycleSectionId.value = '';
    return true;
  }
  return selectCycleSection(windowId);
}

function locateCycleSectionAction(request) {
  const actionId =
    typeof request === 'object' ? String(request?.actionId ?? '') : request;
  if (!findActionDraftById(actionId)) {
    return false;
  }
  selectAction(actionId, { syncRuntimeResult: false });
  if (request?.statePointId) {
    selectStateCurvePoint(request.statePointId);
  }
  if (
    request?.frameIndex != null &&
    request.frameIndex !== '' &&
    Number.isFinite(Number(request.frameIndex))
  ) {
    selectTimelineFrame({
      frameIndex: Number(request.frameIndex),
      statePointId: request.statePointId ?? '',
      source: 'contribution-analysis',
    });
  }
  actionEditFocus.value = {
    ...createEmptyWorkbenchActionEditFocus(actionEditFocus.value.sequence + 1),
    actionId,
    fieldKey: 'startMs',
    label: '贡献分析',
    changeSummary: '从时间窗口贡献返回当前动作修改',
    editOrigin: 'contribution-window',
    focusSource: 'contribution-window',
  };
  sideInspectorActivePanel.value = 'properties';
  dismissedSideInspectorKey.value = '';
  void nextTick().then(() => scrollActionEditFocusIntoView());
  return true;
}

function deleteActionRelation(relationId = selectedActionRelationId.value) {
  if (!actionRelations.value.some(relation => relation.id === relationId)) {
    return false;
  }
  recordWorkbenchHistorySnapshot();
  actionRelations.value = actionRelations.value.filter(
    relation => relation.id !== relationId
  );
  selectedActionRelationId.value = '';
  markDraftDirty();
  return true;
}

function toggleBoxSelectionMode() {
  boxSelectionMode.value = !boxSelectionMode.value;
  if (boxSelectionMode.value) {
    selectedActionRelationId.value = '';
    closeActionContextMenu();
  }
}

function setWorkbenchActionSelection(
  actionIds,
  primaryActionId,
  { anchorActionId = primaryActionId } = {}
) {
  const normalized = normalizeWorkbenchActionSelection(
    actionDrafts.value,
    actionIds,
    primaryActionId
  );
  selectedActionIds.value = normalized.selectedActionIds;
  selectedActionId.value = normalized.primaryActionId;
  actionSelectionAnchorId.value = normalized.selectedActionIds.includes(
    anchorActionId
  )
    ? anchorActionId
    : normalized.primaryActionId;
  return normalized;
}

function openActionContextMenu({
  actionId = '',
  x = 0,
  y = 0,
  targetStartMs = undefined,
} = {}) {
  if (actionId && !selectedActionIds.value.includes(actionId)) {
    selectAction(actionId);
  }
  actionContextMenu.value = {
    kind: 'actions',
    visible: true,
    x: Number(x) || 0,
    y: Number(y) || 0,
    targetStartMs,
  };
}

function openActionRelationContextMenu({ relationId = '', x = 0, y = 0 } = {}) {
  if (!selectActionRelation(relationId)) {
    return;
  }
  actionContextMenu.value = {
    kind: 'relation',
    visible: true,
    x: Number(x) || 0,
    y: Number(y) || 0,
    targetStartMs: undefined,
  };
}

function openCycleBoundaryContextMenu({ boundaryId = '', x = 0, y = 0 } = {}) {
  if (!selectCycleBoundary(boundaryId)) {
    return;
  }
  actionContextMenu.value = {
    kind: 'cycle-boundary',
    visible: true,
    x: Number(x) || 0,
    y: Number(y) || 0,
    targetStartMs: undefined,
  };
}

function closeActionContextMenu() {
  actionContextMenu.value = createClosedActionContextMenu();
}

function createClosedActionContextMenu() {
  return {
    kind: 'actions',
    visible: false,
    x: 0,
    y: 0,
    targetStartMs: undefined,
  };
}

function editEffectSourceAction(actionId) {
  if (!findActionDraftById(actionId)) {
    return;
  }
  selectAction(actionId, { syncRuntimeResult: false });
  sideInspectorActivePanel.value = 'properties';
  dismissedSideInspectorKey.value = '';
  void nextTick().then(() => {
    workbenchRoot.value
      ?.querySelector?.('[data-inspector-panel-key="properties"]')
      ?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  });
}

function locateActionRuleDiagnostic(diagnostic) {
  const actionId = diagnostic?.actionId;
  if (!findActionDraftById(actionId)) {
    return;
  }
  selectAction(actionId, { syncRuntimeResult: false });
  actionEditFocus.value = {
    ...createEmptyWorkbenchActionEditFocus(actionEditFocus.value.sequence + 1),
    actionId,
    fieldKey: diagnostic.editFieldKey || 'startMs',
    label: '排轴规则',
    changeSummary: diagnostic.message ?? '',
    editOrigin: 'rule-diagnostic',
    focusSource: 'action-rule-diagnostic',
  };
  sideInspectorActivePanel.value = 'properties';
  dismissedSideInspectorKey.value = '';
  void nextTick().then(() => {
    scrollActionEditFocusIntoView();
  });
}

function applyActionRuleSuggestedStart(diagnostic) {
  if (!Number.isFinite(Number(diagnostic?.suggestedStartMs))) {
    return;
  }
  locateActionRuleDiagnostic(diagnostic);
  updateAction({ startMs: Number(diagnostic.suggestedStartMs) });
}

function applyActionSelectionState(selectionState = {}) {
  if (!selectionState.shouldSelectAction) {
    return;
  }
  if (selectedActionIds.value.includes(selectionState.actionId)) {
    setWorkbenchActionSelection(
      selectedActionIds.value,
      selectionState.actionId,
      { anchorActionId: actionSelectionAnchorId.value }
    );
    syncActionLibraryCharacterIdFromDraft(
      findActionDraftById(selectionState.actionId)
    );
    if (selectionState.syncRuntimeResult) {
      syncRuntimeResultForSelectedAction(selectionState.actionId);
    }
    return;
  }
  selectAction(selectionState.actionId, {
    syncRuntimeResult: selectionState.syncRuntimeResult ?? false,
  });
}

function applyActionEditState(editState = {}) {
  applyActionSelectionState(editState.actionSelection);
  actionEditFocus.value = { ...(editState.actionEditFocus ?? {}) };
}

function applyActionMutationRuntimeSyncState(syncState = {}) {
  if (!syncState.actionId) {
    return;
  }
  syncRuntimeResultForSelectedAction(syncState.actionId);
}

function applyActionMutationRuntimeSyncRequest(options = {}) {
  workbenchFlowRuntime.applyActionMutationRuntimeSync(
    createWorkbenchActionMutationRuntimeSyncRequest(options)
  );
}

function captureActionMutationRuntimeReviewState() {
  return {
    shouldSyncRuntimeResult: shouldSyncRuntimeResultOnActionSelect(),
    selectedRuntimeActionId: getSelectedRuntimeStatePointActionId(),
  };
}

function selectStateCurvePoint(pointId) {
  const statePointId = pointId || '';
  if (!statePointId) {
    selectedStateCurvePointId.value = '';
    stateCurveFocusMode.value = 'all';
    return;
  }
  if (isRuntimeStatePointId(statePointId)) {
    focusRuntimeStateCurvePoint(statePointId);
    return;
  }
  selectedStateCurvePointId.value = statePointId;
}

const EXPLICIT_CN_CURSOR_SOURCES = new Set([
  'timeline-cursor',
  'timeline-playback',
  'timeline-playback-step',
  'timeline-playback-range',
]);

function selectTimelineFrame({
  frameIndex = null,
  timeMs = null,
  alignAtOrAfter = false,
  statePointId = '',
  source = 'timeline-grid',
} = {}) {
  if (cnCompactWorkbench.value && !EXPLICIT_CN_CURSOR_SOURCES.has(source)) {
    return;
  }
  if (source !== 'timeline-playback') {
    pauseTimelinePlayback();
  }
  const hasFrameIndex =
    frameIndex !== null && frameIndex !== undefined && frameIndex !== '';
  let requestedFrame;
  if (hasFrameIndex) {
    requestedFrame = Number(frameIndex);
  } else if (alignAtOrAfter && Number.isFinite(Number(timeMs))) {
    requestedFrame = Math.ceil(Math.max(0, Number(timeMs)) / WORKBENCH_FRAME_MS - 1e-6);
  } else {
    requestedFrame = msToFrame(timeMs);
  }
  timelineCursorFrameIndex.value = clampNumber(
    Math.round(requestedFrame),
    0,
    msToFrame(scenario.value.time.durationMs)
  );
  if (!isCnPlanning.value && !statePointId && ['timeline-grid', 'timeline-cursor'].includes(source)) {
    workbenchFlowRuntime.applyRuntimePointSelection({ statePointId: '' });
  }
}

function toggleTimelinePlayback() {
  return timelinePlaybackRunning.value
    ? pauseTimelinePlayback()
    : startTimelinePlayback();
}

function startTimelinePlayback() {
  if (timelinePlaybackRunning.value) {
    return true;
  }
  const range = timelinePlaybackRange.value;
  const cursorOutsideRange =
    timelineCursorFrameIndex.value < range.startFrame ||
    timelineCursorFrameIndex.value > range.lastFrame;
  const axisFinished =
    !range.loop && timelineCursorFrameIndex.value >= range.endFrame;
  if (cursorOutsideRange || axisFinished) {
    selectTimelineFrame({
      frameIndex: range.startFrame,
      source: 'timeline-playback',
    });
  }
  timelinePlaybackRunning.value = true;
  timelinePlaybackLastTimestamp = null;
  timelinePlaybackFrameRemainder = 0;
  scheduleTimelinePlaybackFrame();
  return true;
}

function pauseTimelinePlayback() {
  const wasRunning = timelinePlaybackRunning.value;
  timelinePlaybackRunning.value = false;
  timelinePlaybackLastTimestamp = null;
  timelinePlaybackFrameRemainder = 0;
  if (
    timelinePlaybackAnimationFrameId !== null &&
    typeof window !== 'undefined'
  ) {
    window.cancelAnimationFrame?.(timelinePlaybackAnimationFrameId);
  }
  timelinePlaybackAnimationFrameId = null;
  return wasRunning;
}

function scheduleTimelinePlaybackFrame() {
  if (
    !timelinePlaybackRunning.value ||
    typeof window === 'undefined' ||
    typeof window.requestAnimationFrame !== 'function'
  ) {
    return;
  }
  timelinePlaybackAnimationFrameId = window.requestAnimationFrame(
    advanceTimelinePlaybackClock
  );
}

function advanceTimelinePlaybackClock(timestamp) {
  timelinePlaybackAnimationFrameId = null;
  if (!timelinePlaybackRunning.value) {
    return;
  }
  if (timelinePlaybackLastTimestamp === null) {
    timelinePlaybackLastTimestamp = timestamp;
    scheduleTimelinePlaybackFrame();
    return;
  }
  const elapsedMs = Math.max(0, timestamp - timelinePlaybackLastTimestamp);
  timelinePlaybackLastTimestamp = timestamp;
  const frameRate = Math.max(1, Number(scenario.value.time.fps) || 60);
  const frameProgress =
    timelinePlaybackFrameRemainder +
    (elapsedMs * frameRate * timelinePlaybackRate.value) / 1000;
  const frameDelta = Math.floor(frameProgress);
  timelinePlaybackFrameRemainder = frameProgress - frameDelta;
  if (frameDelta > 0) {
    advanceTimelinePlaybackFrames(frameDelta);
  }
  scheduleTimelinePlaybackFrame();
}

function advanceTimelinePlaybackFrames(frameDelta) {
  const range = timelinePlaybackRange.value;
  if (range.loop) {
    const span = Math.max(1, range.endFrame - range.startFrame);
    const current =
      timelineCursorFrameIndex.value >= range.startFrame &&
      timelineCursorFrameIndex.value < range.endFrame
        ? timelineCursorFrameIndex.value
        : range.startFrame;
    selectTimelineFrame({
      frameIndex:
        range.startFrame +
        positiveModulo(current - range.startFrame + frameDelta, span),
      source: 'timeline-playback',
    });
    return;
  }
  const nextFrame = Math.min(
    range.endFrame,
    timelineCursorFrameIndex.value + frameDelta
  );
  selectTimelineFrame({
    frameIndex: nextFrame,
    source: 'timeline-playback',
  });
  if (nextFrame >= range.endFrame) {
    pauseTimelinePlayback();
  }
}

function stepTimelinePlaybackFrame(direction) {
  pauseTimelinePlayback();
  const range = timelinePlaybackRange.value;
  const step = Number(direction) < 0 ? -1 : 1;
  if (range.loop) {
    const span = Math.max(1, range.endFrame - range.startFrame);
    const current =
      timelineCursorFrameIndex.value >= range.startFrame &&
      timelineCursorFrameIndex.value < range.endFrame
        ? timelineCursorFrameIndex.value
        : range.startFrame;
    selectTimelineFrame({
      frameIndex:
        range.startFrame +
        positiveModulo(current - range.startFrame + step, span),
      source: 'timeline-playback-step',
    });
    return;
  }
  selectTimelineFrame({
    frameIndex: clampNumber(
      timelineCursorFrameIndex.value + step,
      range.startFrame,
      range.endFrame
    ),
    source: 'timeline-playback-step',
  });
}

function updateTimelinePlaybackRate(value) {
  const rate = Number(value);
  if (!TIMELINE_PLAYBACK_RATES.has(rate)) {
    return false;
  }
  timelinePlaybackRate.value = rate;
  timelinePlaybackLastTimestamp = null;
  timelinePlaybackFrameRemainder = 0;
  return true;
}

function updateTimelineDuration(value) {
  const durationChange = createWorkbenchTimelineDurationChange({
    currentDurationMs: timelineDurationMs.value,
    requestedDurationMs: value,
    actions: isCnPlanning.value ? cnPlanningActions.value : scenario.value.actions,
    cycleBoundaries: cycleBoundaries.value,
    effectIntervals: isCnPlanning.value ? [] : effectIntervalProjection.value.timelineIntervals,
    runtimeEvents: isCnPlanning.value ? [] : collectTimelineDurationRuntimeEvents(),
  });
  if (!durationChange.allowed) {
    draftStatus.value = durationChange.message;
    return false;
  }
  if (durationChange.durationMs === timelineDurationMs.value) {
    return true;
  }
  pauseTimelinePlayback();
  recordWorkbenchHistorySnapshot();
  timelineDurationMs.value = durationChange.durationMs;
  timelineCursorFrameIndex.value = Math.min(
    timelineCursorFrameIndex.value,
    msToFrame(durationChange.durationMs)
  );
  markDraftDirty();
  draftStatus.value = `时间轴已调整为 ${durationChange.durationMs / 1000}s（未保存）`;
  return true;
}

function collectTimelineDurationRuntimeEvents() {
  const verifiedRuntime = simulationResult.value.verifiedCombatRuntime ?? {};
  return [
    ...(verifiedRuntime.damageEvents ?? []),
    ...(verifiedRuntime.resourceEvents ?? []),
    ...(verifiedRuntime.kiboResourceEvents ?? []),
    ...(verifiedRuntime.effectTimeline?.events ?? []),
    ...(verifiedRuntime.tuningMarkRuntime?.events ?? []),
  ];
}

function updateTimelinePlaybackRangeMode(mode) {
  const nextMode = mode === 'section' ? 'section' : 'axis';
  if (nextMode === 'section' && !cycleBoundaries.value.length) {
    return false;
  }
  pauseTimelinePlayback();
  timelinePlaybackRangeMode.value = nextMode;
  if (nextMode === 'section') {
    selectTimelineFrame({
      frameIndex: timelinePlaybackRange.value.startFrame,
      source: 'timeline-playback-range',
    });
  }
  return true;
}

function positiveModulo(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

function isRuntimeStatePointId(pointId) {
  return Boolean(
    findRuntimeStatePointContextById(runtimeOutputs.value, pointId)
  );
}

function focusRuntimeStateCurvePoint(pointId) {
  runtimeReviewActiveTab.value = 'resource';
  dispatchWorkbenchFlowAction(
    mainFlowActionSurface.value.createRuntimeSelectionFlowAction({
      source: 'state-curve-point',
      statePointId: pointId,
      payload: {
        preserveStateCurveFilters: true,
      },
    })
  );
}

function selectRuntimeStatePoint(pointId) {
  workbenchFlowRuntime.applyRuntimePointSelection({
    statePointId: pointId,
  });
}

function applyRuntimeViewPatch(patch = {}) {
  applyWorkbenchRuntimeViewPatch(patch, {
    setSelectedStatePointId: statePointId => {
      selectedStateCurvePointId.value = statePointId;
    },
    setStateCurveFocusMode: mode => {
      stateCurveFocusMode.value = mode;
    },
    setStateCurveLayerFilters: filters => {
      stateCurveLayerFilters.value = filters;
    },
    setStateCurveTrackFilters: filters => {
      stateCurveTrackFilters.value = filters;
    },
    setCalculatorScope: scope => {
      calculatorDiagnosticScope.value = scope;
    },
    pulseCalculatorFocus: () => {
      calculatorDiagnosticFocus.value = {
        scope: calculatorDiagnosticScope.value,
        sequence: calculatorDiagnosticFocus.value.sequence + 1,
      };
    },
    setRuntimeLogFocus: focus => {
      runtimeLogFocus.value = focus;
    },
    selectRuntimeActionStatePoint: statePointId => {
      selectActionFromRuntimeStatePoint(statePointId);
    },
    selectRuntimeStatePoint: statePointId => {
      selectRuntimeStatePoint(statePointId);
    },
  });
}

function dispatchWorkbenchFlowAction(action = {}) {
  if (shouldLoadRuntimeDiagnostics(action)) {
    const diagnosticsReady = ensureRuntimeDiagnosticsLoaded();
    if (diagnosticsReady instanceof Promise) {
      return diagnosticsReady.then(() =>
        finalizeWorkbenchFlowAction(
          action,
          dispatchWorkbenchFlowActionNow(action)
        )
      );
    }
  }

  return finalizeWorkbenchFlowAction(
    action,
    dispatchWorkbenchFlowActionNow(action)
  );
}

function finalizeWorkbenchFlowAction(action, result) {
  const timelineFrame = action?.payload?.timelineFrame;
  if (result?.handled && timelineFrame) {
    selectTimelineFrame(timelineFrame);
  }
  return result;
}

function dispatchWorkbenchFlowActionNow(action = {}) {
  const result = workbenchFlowController.dispatch(action);
  workbenchFlowDispatchState.value = createWorkbenchFlowDispatchState({
    result,
    previousState: workbenchFlowDispatchState.value,
  });
  syncSideInspectorPanelForFlowResult(result);
  scheduleActionEditFocusScroll(result);
  scheduleRuntimeSelectedDetailScroll(result);
  return result;
}

function syncSideInspectorPanelForFlowResult(result = {}) {
  if (!result.handled) {
    return;
  }
  if (
    [
      WORKBENCH_FLOW_ACTION_KINDS.FOCUS_RUNTIME_ACTION,
      WORKBENCH_FLOW_ACTION_KINDS.FOCUS_EDIT_SOURCE,
    ].includes(result.kind)
  ) {
    sideInspectorActivePanel.value = 'properties';
    dismissedSideInspectorKey.value = '';
    return;
  }
  if (
    [
      WORKBENCH_FLOW_ACTION_KINDS.OPEN_RUNTIME_RESULTS,
      WORKBENCH_FLOW_ACTION_KINDS.SELECT_RUNTIME_RESULT,
      WORKBENCH_FLOW_ACTION_KINDS.SELECT_RUNTIME_STATE_POINT,
      WORKBENCH_FLOW_ACTION_KINDS.SELECT_CONTRIBUTION_POINT,
      WORKBENCH_FLOW_ACTION_KINDS.RETURN_RUNTIME_RESULT,
    ].includes(result.kind)
  ) {
    if (sideInspectorActivePanel.value !== 'analysis') {
      sideInspectorActivePanel.value = 'runtime-detail';
    }
    dismissedSideInspectorKey.value = '';
  }
}

function shouldLoadRuntimeDiagnostics(action = {}) {
  return [
    WORKBENCH_FLOW_ACTION_KINDS.OPEN_RUNTIME_RESULTS,
    WORKBENCH_FLOW_ACTION_KINDS.SELECT_RUNTIME_RESULT,
    WORKBENCH_FLOW_ACTION_KINDS.SELECT_RUNTIME_STATE_POINT,
    WORKBENCH_FLOW_ACTION_KINDS.SELECT_CONTRIBUTION_POINT,
    WORKBENCH_FLOW_ACTION_KINDS.RETURN_RUNTIME_RESULT,
  ].includes(action.kind);
}

function ensureRuntimeDiagnosticsLoaded() {
  if (runtimeDiagnosticsStatus.value === 'ready') {
    return true;
  }
  if (getProjectSimulationSkillDiagnosticsStatus().loaded) {
    runtimeDiagnosticsStatus.value = 'ready';
    return true;
  }
  if (runtimeDiagnosticsLoadPromise) {
    return runtimeDiagnosticsLoadPromise;
  }

  runtimeDiagnosticsStatus.value = 'loading';
  runtimeDiagnosticsLoadPromise =
    import('../simulation/projection/workbenchSkillDiagnosticsLoader')
      .then(({ getWorkbenchSkillDiagnostics }) =>
        getWorkbenchSkillDiagnostics()
      )
      .then(diagnostics => {
        installProjectSimulationSkillDiagnostics(diagnostics);
        runtimeDiagnosticsStatus.value = 'ready';
        runtimeDiagnosticsRevision.value += 1;
        return true;
      })
      .catch(() => {
        runtimeDiagnosticsStatus.value = 'failed';
        return false;
      })
      .finally(() => {
        runtimeDiagnosticsLoadPromise = null;
      });
  return runtimeDiagnosticsLoadPromise;
}

function scheduleActionEditFocusScroll(result = {}) {
  if (!shouldScrollActionEditFocusIntoView(result)) {
    return;
  }
  void nextTick().then(() => {
    scrollActionEditFocusIntoView();
  });
}

function shouldScrollActionEditFocusIntoView(result = {}) {
  if (!result.handled) {
    return false;
  }
  return [
    WORKBENCH_FLOW_ACTION_KINDS.FOCUS_RUNTIME_ACTION,
    WORKBENCH_FLOW_ACTION_KINDS.FOCUS_EDIT_SOURCE,
  ].includes(result.kind);
}

function scheduleRuntimeSelectedDetailScroll(result = {}) {
  if (!shouldScrollRuntimeSelectedDetailIntoView(result)) {
    return;
  }
  void nextTick().then(() => {
    scrollRuntimeSelectedDetailIntoView();
  });
}

function shouldScrollRuntimeSelectedDetailIntoView(result = {}) {
  if (!result.handled) {
    return false;
  }
  return [
    WORKBENCH_FLOW_ACTION_KINDS.OPEN_RUNTIME_RESULTS,
    WORKBENCH_FLOW_ACTION_KINDS.SELECT_RUNTIME_RESULT,
    WORKBENCH_FLOW_ACTION_KINDS.SELECT_RUNTIME_STATE_POINT,
    WORKBENCH_FLOW_ACTION_KINDS.SELECT_CONTRIBUTION_POINT,
    WORKBENCH_FLOW_ACTION_KINDS.RETURN_RUNTIME_RESULT,
  ].includes(result.kind);
}

function scrollRuntimeSelectedDetailIntoView() {
  if (typeof document === 'undefined') {
    return;
  }
  const sideInspectorScroll = document.querySelector(
    '[data-testid="workbench-side-inspector-scroll"]'
  );
  if (sideInspectorScroll) {
    sideInspectorScroll.scrollTop = 0;
  }
}

function scrollActionEditFocusIntoView() {
  if (typeof document === 'undefined') {
    return;
  }
  const target = getActionEditFocusScrollTarget(actionEditFocus.value);
  scrollWorkbenchPanelTargetIntoView(target, {
    block: 'center',
    inline: 'nearest',
  });
}

function scrollWorkbenchPanelTargetIntoView(target, options = {}) {
  if (!target?.scrollIntoView || typeof window === 'undefined') {
    return;
  }
  const pageScrollLeft = window.scrollX;
  const pageScrollTop = window.scrollY;
  target.scrollIntoView(options);
  if (window.scrollX !== pageScrollLeft || window.scrollY !== pageScrollTop) {
    window.scrollTo(pageScrollLeft, pageScrollTop);
  }
}

function getActionEditFocusScrollTarget(focus = {}) {
  const fieldKey = normalizeActionEditScrollField(focus.fieldKey);
  const selectors = [
    '[data-testid="workbench-action-edit-control"][data-edit-focused="true"]',
  ];
  if (fieldKey) {
    selectors.unshift(
      `[data-testid="workbench-action-edit-control"][data-edit-field="${fieldKey}"]`
    );
  }
  if (fieldKey === 'startMs' || fieldKey === 'durationMs') {
    selectors.unshift(
      `[data-testid="workbench-action-frame-control"][data-edit-field="${fieldKey}"]`
    );
  }
  return selectors
    .map(selector => document.querySelector(selector))
    .find(Boolean);
}

function normalizeActionEditScrollField(fieldKey) {
  if (fieldKey === 'damageSegmentIndex') {
    return 'actionVariantIndex';
  }
  if (fieldKey === 'laneId') {
    return 'actorCharacterId';
  }
  return fieldKey || '';
}

function dispatchRuntimeReviewPrimaryOperation() {
  dispatchWorkbenchFlowAction(
    runtimeReviewPrimaryOperationCommand.value.action
  );
}

function updateStateCurveFocusMode(mode) {
  if (mode === 'selected' && !selectedStateCurvePointId.value) {
    return;
  }
  stateCurveFocusMode.value = mode === 'selected' ? 'selected' : 'all';
}

function updateStateCurveLayerFilter({ layerKey, visible }) {
  if (!layerKey) {
    return;
  }
  stateCurveLayerFilters.value = {
    ...stateCurveLayerFilters.value,
    [layerKey]: Boolean(visible),
  };
}

function updateStateCurveTrackFilter({ trackKey, visible }) {
  if (!trackKey) {
    return;
  }
  stateCurveTrackFilters.value = {
    ...stateCurveTrackFilters.value,
    [trackKey]: Boolean(visible),
  };
}

function focusThreeValueCalculatorScope(
  scope,
  { selectFirstRuntimePoint = true } = {}
) {
  workbenchFlowRuntime.applyCalculatorScope({
    scope,
    selectFirstRuntimePoint,
  });
}

function getFirstRuntimeStatePointId(runtimeProjection) {
  return (
    createRuntimeStatePointContexts(runtimeProjection)[0]?.statePointId ?? ''
  );
}

function selectActionFromRuntimeStatePoint(pointId) {
  const context = findRuntimeStatePointContextById(
    runtimeOutputs.value,
    pointId
  );
  const actionId = context?.row?.actionId;
  const scenarioAction = findScenarioActionById(actionId);
  if (
    !actionId ||
    (!findActionDraftById(actionId) &&
      !isSwitchTriggeredDerivedAction(scenarioAction))
  ) {
    return;
  }
  if (selectedActionIds.value.includes(actionId)) {
    setWorkbenchActionSelection(selectedActionIds.value, actionId, {
      anchorActionId: actionSelectionAnchorId.value,
    });
    syncActionLibraryCharacterIdFromDraft(findActionDraftById(actionId));
    return;
  }
  selectAction(actionId, { syncRuntimeResult: false });
}

function shouldSyncRuntimeResultOnActionSelect() {
  if (isCnPlanning.value) return false;
  if (runtimeOverviewActive.value) {
    return true;
  }
  return Boolean(
    findRuntimeStatePointContextById(
      runtimeOutputs.value,
      selectedStateCurvePointId.value
    )
  );
}

function getSelectedRuntimeStatePointActionId() {
  return (
    findRuntimeStatePointContextById(
      runtimeOutputs.value,
      selectedStateCurvePointId.value
    )?.row?.actionId ?? ''
  );
}

function syncRuntimeResultForSelectedAction(actionId) {
  workbenchFlowRuntime.applyRuntimeFlowPlan(
    workbenchFlowPlanController.createRuntimeEntryPlan({
      actionId,
    })
  );
}

function findRuntimeStatePointContextById(runtimeProjection, statePointId) {
  if (!statePointId) {
    return null;
  }
  return (
    createRuntimeStatePointContexts(runtimeProjection).find(
      context => context.statePointId === statePointId
    ) ?? null
  );
}

function createRuntimeActionResultMap(runtimeProjection) {
  return createRuntimeStatePointContexts(runtimeProjection).reduce(
    (resultMap, context) => {
      const actionId = context?.row?.actionId ?? context?.actionId ?? '';
      const statePointId =
        context?.statePointId ?? context?.runtimeStatePointId ?? '';
      if (!actionId || !statePointId || resultMap[actionId]) {
        return resultMap;
      }

      resultMap[actionId] = {
        actionId,
        statePointId,
      };
      return resultMap;
    },
    {}
  );
}

function findSkillById(skillId) {
  return (
    workbenchSeed.gameData.skills.find(skill => skill.id === Number(skillId)) ??
    null
  );
}

function createCopiedGenerationBatch(sourceBatch, actionCount) {
  const baseBatch =
    sourceBatch && typeof sourceBatch === 'object' ? sourceBatch : {};
  return {
    ...baseBatch,
    batchId: createNextSegmentBatchId(),
    source: 'batch-copy',
    copiedFromBatchId: String(baseBatch.batchId ?? ''),
    variantCount: actionCount,
    segmentCount: actionCount,
    createdAt: new Date().toISOString(),
  };
}

function createNextSegmentBatchId() {
  const maxIndex = actionDrafts.value.reduce((max, action) => {
    const match = String(action.generationBatch?.batchId ?? '').match(
      /^segment-batch-(\d+)$/
    );
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `segment-batch-${String(maxIndex + 1).padStart(4, '0')}`;
}

function createNextActionId() {
  return createNextActionIdFromUsedIds(
    new Set(actionDrafts.value.map(action => action.id))
  );
}

function createNextActionIdFromUsedIds(usedActionIds) {
  const maxIndex = [...usedActionIds].reduce((max, actionId) => {
    const match = String(actionId).match(/^action-(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  const nextActionId = `action-${String(maxIndex + 1).padStart(4, '0')}`;
  usedActionIds.add(nextActionId);
  return nextActionId;
}

function addInsertedActionGroup(
  actionPatches = [],
  { actionRelations: insertedRelations = [], resolveAtStartMs = null } = {}
) {
  const requestedActions = actionPatches.map(patch =>
    createWorkbenchActionDraft(patch)
  );
  if (!requestedActions.length) {
    return { actions: [], proposal: null, committed: false };
  }
  let nextRelations = normalizeWorkbenchActionRelations(
    [...actionRelations.value, ...insertedRelations],
    [...actionDrafts.value, ...requestedActions]
  );
  const placement = resolveActionGroupPlacement(requestedActions, {
    relations: nextRelations,
    resolveAtStartMs,
    requestedLaneId: resolveDraftLaneId(requestedActions[0]),
  });
  const { proposal, committedActions } = placement;
  lastActionPlacementProposal.value = proposal;
  if (!committedActions?.length) {
    return { actions: [], proposal, committed: false };
  }
  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  const insertIndex = resolveInsertIndex();
  recordWorkbenchHistorySnapshot();
  actionDrafts.value = [
    ...actionDrafts.value.slice(0, insertIndex),
    ...committedActions,
    ...actionDrafts.value.slice(insertIndex),
  ];
  nextRelations = normalizeWorkbenchActionRelations(
    nextRelations,
    actionDrafts.value
  );
  actionRelations.value = nextRelations;
  setWorkbenchActionSelection(
    committedActions.map(action => action.id),
    committedActions[0].id,
    { anchorActionId: committedActions[0].id }
  );
  applyActionMutationRuntimeSyncRequest({
    actionId: committedActions[0].id,
    runtimeReviewState,
    selectedActionChanged: true,
    affectedActionIds: committedActions.map(action => action.id),
  });
  markDraftDirty();
  return {
    actions: committedActions,
    relations: insertedRelations,
    proposal,
    committed: true,
  };
}

function resolveActionGroupPlacement(
  actions,
  { relations = [], resolveAtStartMs = null, requestedLaneId = '' } = {},
  attempt = 0
) {
  if (!attempt && isConstraintAssistedPlacement() && resolveAtStartMs) {
    const anchor = resolveActionGroupPlacement(actions.slice(0, 1), {
      relations,
      requestedLaneId,
    });
    if (!anchor.committedActions?.length) {
      return { actions, proposal: anchor.proposal, committedActions: null };
    }
    actions = (resolveAtStartMs(anchor.committedActions[0].startMs) ?? []).map(
      patch => createWorkbenchActionDraft(patch)
    );
  }
  const proposal = createActionPlacementProposal({
    requestedActions: actions,
    relations,
    requestedLaneId,
  });
  const committedActions = applyConstraintAssistedProposal(
    proposal,
    actions
  )?.map(action => createWorkbenchActionDraft(action));
  if (
    !committedActions?.length ||
    !resolveAtStartMs ||
    committedActions[0].startMs === actions[0].startMs
  ) {
    return { actions, proposal, committedActions };
  }
  if (attempt >= 2) {
    draftStatus.value = '动作形态与最终落点无法稳定解析';
    return { actions, proposal, committedActions: null };
  }
  const resolvedActions = (
    resolveAtStartMs(committedActions[0].startMs) ?? []
  ).map(patch => createWorkbenchActionDraft(patch));
  return resolvedActions.length
    ? resolveActionGroupPlacement(
        resolvedActions,
        { relations, resolveAtStartMs, requestedLaneId },
        attempt + 1
      )
    : { actions, proposal, committedActions: null };
}

function addInsertedAction(actionPatch, options = {}) {
  const runtimeReviewState = captureActionMutationRuntimeReviewState();
  const baseInsertIndex = resolveInsertIndex();
  const candidateAction = createWorkbenchActionDraft({
    ...actionPatch,
    startMs: options.requestedStartMs ?? resolveInsertStartMs(baseInsertIndex),
  });
  const placement = resolveInsertPlacement(candidateAction, baseInsertIndex);
  const committedPlacement = resolveCommittedInsertPlacement(placement);
  if (!committedPlacement) {
    return {
      action: null,
      placement,
      committed: false,
    };
  }
  const nextAction = createWorkbenchActionDraft({
    ...candidateAction,
    startMs: committedPlacement.startMs,
    note: createInsertionNote(candidateAction.note, committedPlacement),
    insertion: createInsertionMetadata(committedPlacement),
  });
  recordWorkbenchHistorySnapshot();
  actionDrafts.value = [
    ...actionDrafts.value.slice(0, committedPlacement.insertIndex),
    nextAction,
    ...actionDrafts.value.slice(committedPlacement.insertIndex),
  ];
  selectedActionId.value = nextAction.id;
  applyActionMutationRuntimeSyncRequest({
    actionId: nextAction.id,
    runtimeReviewState,
    selectedActionChanged: true,
    affectedActionIds: [nextAction.id],
  });
  markDraftDirty();
  return {
    action: nextAction,
    placement: committedPlacement,
    committed: true,
  };
}

function resolveInsertPlacement(
  candidateAction,
  baseInsertIndex,
  draftSource = actionDrafts.value
) {
  const laneId = resolveDraftLaneId(candidateAction);
  const requestedStartMs = clampNumber(
    candidateAction.startMs,
    0,
    project.value.time.durationMs
  );
  const requestedAction = createWorkbenchActionDraft({
    ...candidateAction,
    startMs: requestedStartMs,
  });
  const proposal = createActionPlacementProposal({
    currentActions: draftSource,
    requestedActions: [requestedAction],
    requestedLaneId: laneId,
  });
  lastActionPlacementProposal.value = proposal;
  return {
    ...resolveLegacyInsertPlacement(
      requestedAction,
      baseInsertIndex,
      draftSource
    ),
    proposal,
  };
}

function resolveLegacyInsertPlacement(
  candidateAction,
  baseInsertIndex,
  draftSource
) {
  const laneId = resolveDraftLaneId(candidateAction);
  const maxStartMs = project.value.time.durationMs;
  const requestedStartMs = clampNumber(candidateAction.startMs, 0, maxStartMs);
  if (candidateAction.type === ACTION_TYPES.SWITCH) {
    return {
      autoDelayed: false,
      conflictActionIds: [],
      insertIndex: baseInsertIndex,
      laneId,
      requestedStartMs,
      startMs: requestedStartMs,
    };
  }
  const durationMs = resolveDraftDurationMs(candidateAction);
  let startMs = requestedStartMs;
  let insertIndex = baseInsertIndex;
  const conflictActionIds = new Set();
  const ranges = draftSource
    .map((action, index) => createDraftTimelineRange(action, index))
    .filter(range => range.laneId === laneId)
    .sort(compareDraftTimelineRanges);

  for (let scanIndex = 0; scanIndex < ranges.length; scanIndex += 1) {
    const range = ranges[scanIndex];
    const endMs = startMs + durationMs;
    if (endMs <= range.startMs || startMs >= range.endMs) {
      continue;
    }
    const nextStartMs = clampNumber(
      range.endMs + NEW_ACTION_INSERT_GAP_MS,
      0,
      maxStartMs
    );
    insertIndex = Math.max(insertIndex, range.index + 1);
    conflictActionIds.add(range.actionId);
    if (nextStartMs <= startMs) {
      startMs = nextStartMs;
      break;
    }
    startMs = nextStartMs;
    scanIndex = -1;
  }

  return {
    autoDelayed: startMs > requestedStartMs,
    conflictActionIds: [...conflictActionIds],
    insertIndex,
    laneId,
    requestedStartMs,
    startMs,
  };
}

function resolveInsertStartMs(insertIndex) {
  const anchor =
    actionDrafts.value[Math.max(0, insertIndex - 1)] ??
    actionDrafts.value[actionDrafts.value.length - 1];
  if (!anchor) {
    return 0;
  }
  const effectiveAnchor =
    effectiveScenarioActionById.value.get(String(anchor.id)) ?? anchor;
  const anchorStartMs = Number(effectiveAnchor.startMs) || 0;
  const anchorDurationMs = Math.max(0, Number(effectiveAnchor.durationMs) || 0);
  return clampNumber(
    anchorStartMs + anchorDurationMs + NEW_ACTION_INSERT_GAP_MS,
    0,
    project.value.time.durationMs
  );
}

function resolveInsertIndex() {
  const selectedIndex = actionDrafts.value.findIndex(
    action => action.id === selectedActionId.value
  );
  return selectedIndex >= 0 ? selectedIndex + 1 : actionDrafts.value.length;
}

function createDraftTimelineRange(action, index) {
  const effectiveAction =
    effectiveScenarioActionById.value.get(String(action.id)) ?? action;
  const startMs = Math.max(0, Number(effectiveAction.startMs) || 0);
  const effectiveDurationMs = Number(effectiveAction.durationMs);
  const durationMs =
    Number.isFinite(effectiveDurationMs) && effectiveDurationMs >= 0
      ? effectiveDurationMs
      : resolveDraftDurationMs(action);
  return {
    actionId: action.id,
    index,
    laneId: resolveDraftLaneId(action),
    startMs,
    endMs: startMs + durationMs,
  };
}

function resolveWorkbenchTimelineLaneTarget(laneId) {
  if(isCnPlanning.value){
    const actor=cnPlanningActors.value.find(actor=>actor.id===laneId);
    if(actor)return {laneId,kind:WORKBENCH_TIMELINE_LANE_KINDS.ACTOR_ACTION,actorId:actor.id,characterId:actor.characterId};
    const group=cnPlanningTimelineTopology.value?.actorGroups.find(group=>group.kiboLane.laneId===laneId&&group.kiboLane.kiboId!=null);
    return group?{laneId,kind:WORKBENCH_TIMELINE_LANE_KINDS.ACTOR_KIBO,actorId:group.actorId,characterId:group.characterId}:null;
  }
  const topology = project.value.metadata.timelineTopology;
  for (const group of topology?.actorGroups ?? []) {
    if (group.actionLane?.laneId === laneId) {
      return {
        laneId,
        kind: WORKBENCH_TIMELINE_LANE_KINDS.ACTOR_ACTION,
        actorId: group.actorId,
        characterId: group.characterId,
      };
    }
    if (group.kiboLane?.laneId === laneId) {
      return {
        laneId,
        kind: WORKBENCH_TIMELINE_LANE_KINDS.ACTOR_KIBO,
        actorId: group.actorId,
        characterId: group.characterId,
      };
    }
  }
  if (topology?.enemyGroup?.eventLane?.laneId === laneId) {
    return {
      laneId,
      kind: WORKBENCH_TIMELINE_LANE_KINDS.ENEMY_EVENT,
      actorId: null,
      characterId: null,
    };
  }
  return null;
}

function resolveDraftLaneId(action) {
  if (action?.type === ACTION_TYPES.ENEMY_EVENT) {
    return ENEMY_TIMELINE_LANE_ID;
  }
  if (action?.type === ACTION_TYPES.KIBO_EVENT) {
    return (
      project.value.metadata.timelineTopology?.actorGroups?.find(
        group => Number(group.characterId) === Number(action.actorCharacterId)
      )?.kiboLane?.laneId ?? SYSTEM_TIMELINE_LANE_ID
    );
  }
  if (canAssignActionLane(action)) {
    const actor = scenario.value.actors.find(
      item => Number(item.characterId) === Number(action.actorCharacterId)
    );
    return actor?.id ?? SYSTEM_TIMELINE_LANE_ID;
  }
  return SYSTEM_TIMELINE_LANE_ID;
}

function resolveDraftDurationMs(action) {
  if (action?.type === ACTION_TYPES.SWITCH) return 0;
  const compiledAction = scenario.value.actions.find(
    item => item.id === action?.id
  );
  const actionResolution =
    simulationResult.value.verifiedActionVariantRuntime?.actionResolutionById?.get?.(
      action?.id
    ) ?? null;
  return Math.max(
    1,
    Number(
      actionResolution?.actionBinding?.actualDurationMs ??
        compiledAction?.durationMs ??
        action.durationMs
    ) || 1
  );
}

function compareDraftTimelineRanges(left, right) {
  return (
    left.startMs - right.startMs ||
    left.endMs - right.endMs ||
    left.index - right.index
  );
}

function createInsertionMetadata(placement) {
  if (!placement.autoDelayed) {
    return null;
  }

  return {
    autoDelayed: true,
    requestedStartMs: placement.requestedStartMs,
    resolvedStartMs: placement.startMs,
    delayedByMs: placement.startMs - placement.requestedStartMs,
    laneId: placement.laneId,
    reason: placement.reason ?? 'same-lane-conflict',
    conflictActionIds: placement.conflictActionIds,
  };
}

function createInsertionNote(note, placement) {
  if (!placement.autoDelayed) {
    return note;
  }

  const message = placement.assisted
    ? `约束辅助：已从 ${placement.requestedStartMs}ms 调整到 ${placement.startMs}ms。`
    : `自动推迟：同轨已有动作占用，已从 ${placement.requestedStartMs}ms 调整到 ${placement.startMs}ms。`;
  return note ? `${note}\n${message}` : message;
}

function applyInsertionLifecyclePatch(action, patch) {
  const nextPatch = { ...patch };
  if (typeof nextPatch.note === 'string') {
    nextPatch.note = stripAutoDelayNote(nextPatch.note);
  }

  if (!shouldClearInsertionForPatch(action, nextPatch)) {
    return nextPatch;
  }

  nextPatch.insertion = null;
  if (nextPatch.note == null) {
    nextPatch.note = stripAutoDelayNote(action.note);
  }
  return nextPatch;
}

function shouldClearInsertionForPatch(action, patch) {
  if (!action.insertion?.autoDelayed) {
    return false;
  }
  return (
    patch.startMs != null ||
    patch.durationMs != null ||
    patch.actorCharacterId != null
  );
}

function clearInsertionForManualEdit(action) {
  if (!action.insertion?.autoDelayed) {
    return {};
  }
  return {
    insertion: null,
    note: stripAutoDelayNote(action.note),
  };
}

function stripAutoDelayNote(note) {
  if (!note) {
    return '';
  }

  return String(note)
    .split(/\r?\n/)
    .filter(line => !AUTO_DELAY_NOTE_PATTERN.test(line.trim()))
    .join('\n')
    .trimEnd();
}

function createInsertionDiagnostics(actions) {
  const autoDelayedItems = actions
    .filter(action => action.insertion?.autoDelayed)
    .map(action => ({
      id: action.id,
      actionId: action.id,
      actionName: action.name,
      laneName:
        action.actor?.name ?? (action.actorId ? action.actorId : '系统'),
      requestedStartMs: action.insertion.requestedStartMs,
      resolvedStartMs: action.insertion.resolvedStartMs,
      delayedByMs: action.insertion.delayedByMs,
      conflictActionIds: action.insertion.conflictActionIds ?? [],
    }));

  return {
    autoDelayedCount: autoDelayedItems.length,
    autoDelayedItems,
  };
}

function canAssignActionLane(action) {
  return [
    ACTION_TYPES.SKILL,
    ACTION_TYPES.SWITCH,
    ACTION_TYPES.RESOURCE,
    ACTION_TYPES.KIBO_EVENT,
  ].includes(action.type);
}

function selectTimelineIdentity(identity = {}) {
  const kind = identity.kind === 'enemy' ? 'enemy' : 'actor';
  selectedActionId.value = '';
  selectedActionIds.value = [];
  actionSelectionAnchorId.value = '';
  selectedStateCurvePointId.value = '';
  selectedTimelineIdentity.value = {
    kind,
    key:
      kind === 'enemy'
        ? `enemy:${scenario.value.enemy.id}`
        : `actor:${Number(identity.characterId)}`,
    label:
      identity.label ??
      (kind === 'enemy'
        ? scenario.value.enemy.name
        : resolveActionEditCharacterName(identity.characterId)),
    characterId: kind === 'actor' ? Number(identity.characterId) : null,
    enemyId: kind === 'enemy' ? Number(identity.enemyId) : null,
    kiboId: kind === 'actor' ? Number(identity.kiboId) || null : null,
  };
  if (kind === 'actor') {
    setActionLibraryCharacterId(identity.characterId);
  }
}

function locateCanonicalTraceFact({
  actionId = '',
  identity = '',
  timeMs = 0,
} = {}) {
  const normalizedActionId = String(actionId ?? '');
  if (
    normalizedActionId &&
    effectiveScenarioActionById.value.has(normalizedActionId)
  ) {
    setWorkbenchActionSelection([normalizedActionId], normalizedActionId, {
      anchorActionId: normalizedActionId,
    });
  }
  const fact = canonicalTraceIndex.value.factsByIdentity.get(String(identity));
  if (fact?.kind === 'effect') {
    const effect = fact.value;
    const selected =
      effect.startMs != null
        ? selectEffectInterval({
            intervalId: effect.identity,
            actionId: normalizedActionId,
            timeMs: effect.startMs,
          })
        : selectEffectEvent(effect.identity);
    if (selected) {
      sideInspectorActivePanel.value = 'runtime-detail';
      return;
    }
  }
  selectTimelineFrame({
    timeMs: Number(timeMs) || 0,
    source: 'canonical-trace-fact',
  });
  dismissedSideInspectorKey.value = '';
  sideInspectorActivePanel.value = 'canonical-trace';
}

function updateCanonicalTraceHitOverride({
  actionId,
  hitIdentity,
  landed = 'inherit',
  criticalMode = 'inherit',
} = {}) {
  if (
    String(actionId ?? '') !== String(selectedActionId.value) ||
    !String(hitIdentity ?? '').trim()
  ) {
    return false;
  }
  const selectedAction = effectiveScenarioActionById.value.get(
    String(selectedActionId.value)
  );
  const editableActionId =
    selectedAction?.derivedAction?.readOnly === true
      ? selectedAction.parentActionId
      : selectedActionId.value;
  const sourceAction = findActionDraftById(editableActionId);
  if (!sourceAction) return false;
  const nextHitOverrides = {
    ...(sourceAction.hitOverrides ?? {}),
  };
  const nextOverride = {
    ...(nextHitOverrides[hitIdentity] ?? {}),
  };
  if (landed === 'inherit') delete nextOverride.willHit;
  else nextOverride.willHit = landed === 'hit';
  if (criticalMode === 'inherit') delete nextOverride.criticalPolicy;
  else nextOverride.criticalPolicy = criticalMode;
  if (Object.keys(nextOverride).length) {
    nextHitOverrides[hitIdentity] = nextOverride;
  } else {
    delete nextHitOverrides[hitIdentity];
  }
  updateAction({ hitOverrides: nextHitOverrides });
  sideInspectorActivePanel.value = 'canonical-trace';
  return true;
}
function dismissSideInspector() {
  dismissedSideInspectorKey.value = sideInspectorSelectionKey.value;
}

function setRuntimeReviewTab(tabKey) {
  if (runtimeReviewTabs.some(tab => tab.key === tabKey)) {
    runtimeReviewActiveTab.value = tabKey;
  }
}

function setSideInspectorPanel(panelKey) {
  if (sideInspectorPanelOptions.value.some(panel => panel.key === panelKey)) {
    sideInspectorActivePanel.value = panelKey;
  }
}

function resolveDefaultSideInspectorPanel() {
  if (selectedStateCurvePointId.value) return 'runtime-detail';
  if (selectedActionId.value) return 'properties';
  return selectedTimelineIdentity.value?.kind === 'enemy'
    ? 'enemy'
    : 'team-loadout';
}

function setActionLibraryCharacterId(characterId) {
  const actor = scenario.value.actors.find(
    item => Number(item.characterId) === Number(characterId)
  );
  if (!actor) {
    return;
  }
  actionLibraryCharacterId.value = Number(actor.characterId);
}

function normalizeActionLibraryCharacterId(nextTeamSlots, characterRemap) {
  actionLibraryCharacterId.value =
    characterRemap.get(Number(actionLibraryCharacterId.value)) ??
    actionLibraryCharacterId.value;
  if (
    !nextTeamSlots.some(
      slot =>
        Number(slot.characterId) === Number(actionLibraryCharacterId.value)
    )
  ) {
    actionLibraryCharacterId.value = nextTeamSlots[0].characterId;
  }
}

function createTeamSlotCharacterRemap(previousTeamSlots, nextTeamSlots) {
  const remap = new Map();
  previousTeamSlots.forEach((slot, index) => {
    const previousCharacterId = Number(slot.characterId);
    const nextCharacterId = Number(nextTeamSlots[index]?.characterId);
    if (previousCharacterId !== nextCharacterId) {
      remap.set(previousCharacterId, nextCharacterId);
    }
  });
  return remap;
}

function syncActionLibraryCharacterIdFromDraft(draft) {
  if (!draft || !canAssignActionLane(draft)) {
    return;
  }
  if (cnCompactWorkbench.value) selectCnPlanningActor(draft.actorCharacterId);
  else setActionLibraryCharacterId(draft.actorCharacterId);
}

function resolveContextSkill(actorCharacterId, preferredSkillId) {
  const preferredSkill = findSkillById(preferredSkillId);
  if (Number(preferredSkill?.characterId) === Number(actorCharacterId)) {
    return preferredSkill;
  }
  return (
    findFirstSkillForCharacter(actorCharacterId) ??
    preferredSkill ??
    workbenchSeed.gameData.skills[0]
  );
}

function normalizeActionEntryInput(input, actorCharacterId) {
  const entry =
    input && typeof input === 'object'
      ? {
          ...input,
          skillId: input.skillId,
          actionVariantIndex:
            input.actionVariantIndex ?? input.damageSegmentIndex ?? 0,
        }
      : (getSkillActionCatalog(getSkillsForCharacter(actorCharacterId), 1).find(
          entry => Number(entry.skillId) === Number(input)
        ) ?? {
          skillId: Number(input),
          actionVariantIndex: 0,
          durationFrames: null,
          durationMs: null,
          timingStatus: 'unresolved',
          timingReasons: ['public-action-entry-missing'],
          label: '动作',
          rawValue: null,
        });
  const mapping = getVerifiedCombatActionMapping({
    type: ACTION_TYPES.SKILL,
    skillId: entry.skillId,
    actionVariantIndex: entry.actionVariantIndex,
    actor: { characterId: actorCharacterId },
  });
  return applyVerifiedActionTiming(entry, mapping);
}

function normalizeKiboActionEntryInput(input, kiboId, actorCharacterId) {
  const entry = {
    ...input,
    type: ACTION_TYPES.KIBO_EVENT,
    kiboId: Number(kiboId) || null,
    skillId: Number(input?.skillId) || null,
    eventType: input?.eventType ?? input?.kind ?? 'activation',
    label: input?.label ?? input?.name ?? '奇波动作',
    actionVariantIndex: Number(input?.actionVariantIndex) || 0,
  };
  const mapping = getVerifiedCombatActionMapping({
    type: ACTION_TYPES.KIBO_EVENT,
    skillId: entry.skillId,
    actionKind: input?.kind ?? input?.eventType ?? null,
    actionVariantIndex: entry.actionVariantIndex,
    kiboId: entry.kiboId,
    actor: {
      characterId: actorCharacterId,
      loadout: { kiboId: entry.kiboId },
    },
  });
  return applyVerifiedActionTiming(entry, mapping);
}

function applyVerifiedActionTiming(entry, mapping) {
  const actionTiming = mapping?.actionTiming ?? null;
  if (
    !actionTiming &&
    entry?.timingStatus === 'applied' &&
    Number.isFinite(Number(entry.durationMs)) &&
    Number(entry.durationMs) > 0
  ) {
    return {
      ...entry,
      identity: mapping?.identity ?? entry.identity ?? null,
      sourceSkillId:
        mapping?.sourceSkillId ?? entry.sourceSkillId ?? entry.skillId,
      actionKind: mapping?.actionKind ?? entry.actionKind ?? entry.kind ?? null,
      needsTimingData: false,
      attackInputSegments: entry.attackInputSegments ?? [],
      attackInputSourceSegments:
        entry.attackInputSourceSegments ?? entry.attackInputSegments ?? [],
      mechanicsClassification: entry.mechanicsClassification ?? 'unresolved',
    };
  }
  const timingStatus = actionTiming?.status ?? 'unresolved';
  const durationFrames =
    timingStatus === 'applied'
      ? Number(actionTiming?.occupancy?.durationFrames) || null
      : null;
  const scheduling = resolveWorkbenchActionScheduling({
    timingStatus,
    durationFrames,
    actionScheduling: mapping?.actionScheduling,
  });
  return {
    ...entry,
    identity: mapping?.identity ?? entry.identity ?? null,
    sourceSkillId:
      mapping?.sourceSkillId ?? entry.sourceSkillId ?? entry.skillId,
    actionKind: mapping?.actionKind ?? entry.actionKind ?? entry.kind ?? null,
    durationFrames,
    durationMs: durationFrames ? frameToMs(durationFrames) : null,
    timingStatus,
    timingReasons: actionTiming?.reasons ?? [
      'verified-action-timing-mapping-missing',
    ],
    timingSource: actionTiming?.occupancy?.sourceKind ?? null,
    timingSourceIdentity:
      actionTiming?.occupancy?.sourceIdentity ??
      actionTiming?.sourceIdentity ??
      null,
    needsTimingData: timingStatus !== 'applied',
    schedulingStatus: scheduling.status,
    schedulingKind: scheduling.kind,
    planningDurationFrames: scheduling.planningDurationFrames ?? null,
    actionScheduling: mapping?.actionScheduling ?? null,
    controlSubSkillIndex: scheduling.selectedSubSkillIndex,
    sourceEvidenceStatus:
      mapping?.sourceEvidenceStatus ?? mapping?.classification ?? 'unresolved',
    scenarioRuntimeStatus:
      mapping?.scenarioRuntimeStatus ?? mapping?.classification ?? 'unresolved',
    attackInputSegments: mapping?.attackInputSegments ?? [],
    attackInputSourceSegments:
      mapping?.attackInputSourceSegments ?? mapping?.attackInputSegments ?? [],
    mechanicsClassification: mapping?.classification ?? 'unresolved',
  };
}

function isActionEntrySchedulable(entry) {
  return (
    entry?.mechanicsClassification !== 'loading' &&
    Number.isInteger(Number(entry?.skillId)) &&
    Number(entry.skillId) > 0
  );
}

function formatUnschedulableActionMessage(entry) {
  return `${entry?.label ?? entry?.name ?? '动作'}的公开目录映射尚未加载，暂时不能加入时间轴`;
}

function resolveSkillInsertLevel(actorCharacterId, skill) {
  const shouldInheritLevel =
    Number(selectedDraft.value.actorCharacterId) === actorCharacterId &&
    Number(selectedDraft.value.skillId) === Number(skill.id);
  return shouldInheritLevel ? selectedDraft.value.level : 1;
}

function normalizeActionPatch(action, patch) {
  const normalizedPatch = { ...patch };
  if (
    normalizedPatch.actionVariantIndex != null ||
    normalizedPatch.damageSegmentIndex != null
  ) {
    const actionVariantIndex = Number(
      normalizedPatch.actionVariantIndex ?? normalizedPatch.damageSegmentIndex
    );
    normalizedPatch.actionVariantIndex = actionVariantIndex;
    normalizedPatch.damageSegmentIndex = actionVariantIndex;
  }
  if (normalizedPatch.actorCharacterId != null) {
    normalizedPatch.actorCharacterId = Number(normalizedPatch.actorCharacterId);

    if (
      action.type === ACTION_TYPES.SWITCH &&
      Number(action.targetCharacterId) === normalizedPatch.actorCharacterId
    ) {
      normalizedPatch.targetCharacterId = resolveAlternateActorCharacterId(
        normalizedPatch.actorCharacterId
      );
    }
  }
  return normalizedPatch;
}

function resolveSkillForActionPatch(action, patch, actorCharacterId) {
  const requestedSkill =
    findSkillById(patch.skillId ?? action.skillId) ??
    findSkillById(action.skillId);
  if (
    patch.actorCharacterId != null &&
    Number(requestedSkill?.characterId) !== Number(actorCharacterId)
  ) {
    return findFirstSkillForCharacter(actorCharacterId) ?? requestedSkill;
  }
  return requestedSkill ?? findFirstSkillForCharacter(actorCharacterId);
}

function findFirstSkillForCharacter(characterId) {
  return getSkillsForCharacter(characterId)[0] ?? null;
}

function resolveAlternateActorCharacterId(sourceCharacterId) {
  return (
    scenario.value.actors.find(
      actor => Number(actor.characterId) !== Number(sourceCharacterId)
    )?.characterId ?? selection.value.characterId
  );
}

function clampNumber(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return min;
  }
  return Math.min(max, Math.max(min, number));
}

function createSideInspectorPanelOrders(inspectorMode, identityKind = '') {
  if (inspectorMode === 'runtime-detail') {
    return {
      runtimeDetail: 0,
      actionRules: 1,
      properties: 2,
      configuration: 3,
      enemy: 4,
      teamLoadout: 5,
      analysis: 6,
    };
  }

  if (identityKind === 'actor') {
    return {
      teamLoadout: 0,
      properties: 1,
      configuration: 2,
      actionRules: 3,
      runtimeDetail: 4,
      enemy: 5,
      analysis: 6,
    };
  }

  if (identityKind === 'enemy') {
    return {
      enemy: 0,
      properties: 1,
      configuration: 2,
      actionRules: 3,
      runtimeDetail: 4,
      teamLoadout: 5,
      analysis: 6,
    };
  }

  return {
    properties: 0,
    actionRules: 1,
    configuration: 2,
    enemy: 3,
    runtimeDetail: 4,
    teamLoadout: 5,
    analysis: 6,
  };
}

function getLocalStorage() {
  if (typeof window === 'undefined') return null;
  const storage=window.localStorage;
  if(!IS_CN_BOSS_RELEASE)return storage;
  // Keep trial projects, presets and layout separate from the ordinary editor.
  return {
    getItem: key=>storage.getItem(`cn-boss:${key}`),
    setItem: (key,value)=>storage.setItem(`cn-boss:${key}`,value),
    removeItem: key=>storage.removeItem(`cn-boss:${key}`),
  };
}
</script>

<style scoped>
.cn-team-bonus-button { gap: 4px; white-space: nowrap; }
.cn-team-bonus-count {
  padding: 0 4px;
  border-radius: var(--r-btn);
  color: var(--mark-deep);
  background: var(--mark-soft);
  font-variant-numeric: tabular-nums;
}
.cn-review-control {
  padding: 3px 7px;
  border: 1px solid #648e8d;
  border-radius: 4px;
  background: #233d40;
  color: #e3f4ee;
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}
.cn-review-control:disabled { opacity: 0.55; cursor: default; }
.cn-review-status { display: flex; align-items: center; gap: 8px; color: #afc4cd; font-size: 12px; }
.cn-planning-switch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  background: #1b2c31;
  color: #d6f2ed;
  font-size: 12px;
}
.cn-planning-switch button,
.cn-planning-workspace select {
  padding: 6px 8px;
  border: 1px solid #548c85;
  border-radius: 4px;
  background: #192529;
  color: #e9f9f6;
}
.cn-planning-switch button:disabled { opacity: 0.5; }
.cn-planning-workspace .timeline-area { height: calc(100dvh - 240px); min-height: 440px; }
.cn-timeline-status { margin: 0; font-size: 12px; line-height: 1.5; color: #b6d7d0; }
.cn-timeline-status[data-status='blocked'] { color: #efbe7d; }
.cn-source-info { color: #9cb8b2; font-size: 12px; overflow-wrap: anywhere; }
.cn-source-info summary { cursor: pointer; }
.cn-configuration { padding: 14px; display: grid; gap: 12px; min-width: 0; }
.cn-configuration h2 { margin: 0; font-size: 15px; }
.cn-team-fields { display: flex; flex-wrap: wrap; gap: 12px; }
.cn-team-fields label { display: grid; gap: 6px; font-size: 12px; }
@media (max-width:760px) {
  .cn-planning-workspace.workbench-grid { grid-template-areas: 'actions' 'mainflow'; }
  .cn-planning-workspace .action-library { max-height: 280px; overflow-y: auto; }
}
.workbench {
  min-height: 100vh;
  background: #11161b;
  color: #ffffff;
}

.top-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  min-height: 46px;
  padding: 0 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: #101419;
}

.workbench-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #d9dee3;
  font-weight: 700;
}

.nav-icon {
  width: 16px;
  height: 16px;
}

.nav-side {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.nav-actions {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  justify-content: flex-end;
  gap: 5px;
}

.draft-status {
  color: #8f9aa3;
  font-size: 12px;
}

.nav-button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 28px;
  padding: 4px 8px;
  border: 1px solid rgba(121, 199, 185, 0.38);
  border-radius: 4px;
  background: rgba(121, 199, 185, 0.12);
  color: #dff6f1;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
}

.nav-button.icon-only {
  width: 28px;
  padding: 0;
  justify-content: center;
}

.nav-button.active,
.nav-button.run-command {
  border-color: rgba(121, 199, 185, 0.72);
  background: rgba(121, 199, 185, 0.2);
}

.nav-button.secondary {
  border-color: rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  color: #d9dee3;
}

.nav-button:hover {
  filter: brightness(1.16);
}

.nav-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
  filter: none;
}

.button-icon {
  width: 14px;
  height: 14px;
}

.project-menu {
  position: relative;
  z-index: 90;
}

.project-menu summary {
  display: inline-flex;
  min-height: 28px;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.06);
  color: #d9dee3;
  font-size: 12px;
  cursor: pointer;
  list-style: none;
}

.project-menu summary::-webkit-details-marker {
  display: none;
}

.project-menu[open] summary {
  border-color: rgba(121, 199, 185, 0.68);
  background: rgba(121, 199, 185, 0.14);
}

.menu-chevron {
  width: 11px;
  height: 11px;
  transition: transform 140ms ease;
}

.project-menu[open] .menu-chevron {
  transform: rotate(180deg);
}

.project-menu-panel {
  position: absolute;
  top: calc(100% + 7px);
  right: 0;
  display: grid;
  width: 210px;
  gap: 4px;
  padding: 7px;
  border: 1px solid rgba(121, 199, 185, 0.34);
  border-radius: 4px;
  background: #10161b;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.52);
}

.project-menu-panel button {
  display: grid;
  min-height: 31px;
  grid-template-columns: 18px minmax(0, 1fr);
  align-items: center;
  gap: 7px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: #dbe3e7;
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.project-menu-panel button:hover,
.project-menu-panel button:focus-visible {
  border-color: rgba(121, 199, 185, 0.34);
  background: #1d2a28;
  outline: none;
}

.project-menu-panel button:disabled {
  cursor: not-allowed;
  opacity: 0.42;
}

.project-menu-status {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
  padding: 7px 5px 2px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.project-menu-status span {
  color: #73818a;
  font-size: 9px;
}

.project-import-input {
  display: none;
}

.workbench-grid {
  display: grid;
  grid-template-columns:
    minmax(0, var(--workbench-left-panel-width, 260px))
    10px
    minmax(0, 1fr);
  grid-template-areas:
    'actions left-resizer mainflow'
    'actions left-resizer review';
  gap: 12px 0;
  padding: 10px;
}

.action-library {
  position: sticky;
  top: 58px;
  grid-area: actions;
  min-width: 0;
  max-height: calc(100vh - 70px);
  overflow-x: hidden;
  overflow-y: auto;
}

.primary-flow {
  display: grid;
  grid-area: mainflow;
  align-content: start;
  gap: 14px;
  min-width: 0;
}

.timeline-area {
  height: calc(100dvh - 120px);
  min-height: 660px;
}

.review-workspace {
  display: grid;
  grid-area: review;
  align-content: start;
  gap: 14px;
  min-width: 0;
}

.secondary-workspace-tools {
  display: grid;
  gap: 8px;
}

.runtime-review-stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: 14px;
  min-width: 0;
}

.runtime-review-stack[data-runtime-review-layout='result-check'] {
  grid-template-columns: minmax(0, 1fr);
  align-items: stretch;
  gap: 10px;
}

.runtime-review-tabs {
  display: inline-flex;
  grid-column: 1 / -1;
  align-items: center;
  justify-self: start;
  gap: 2px;
  padding: 2px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 4px;
  background: #171e23;
}

.runtime-review-tabs button {
  display: inline-flex;
  min-height: 30px;
  align-items: center;
  gap: 5px;
  padding: 0 10px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #8f9aa3;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
}

.runtime-review-tabs button[data-active='true'] {
  background: rgba(121, 199, 185, 0.15);
  color: #e7fffa;
}

.runtime-review-tabs svg {
  width: 14px;
  height: 14px;
}

.runtime-review-primary-bar {
  display: flex;
  grid-column: 1 / -1;
  justify-content: flex-end;
  min-width: 0;
}

.runtime-review-primary-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid rgba(121, 199, 185, 0.42);
  border-radius: 4px;
  background: rgba(121, 199, 185, 0.14);
  color: #d7fff8;
  font-size: 13px;
  font-weight: 800;
}

.runtime-review-primary-action:disabled {
  border-color: rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.05);
  color: #7f8991;
  cursor: not-allowed;
}

.runtime-review-primary-action-icon {
  width: 15px;
  height: 15px;
}

.timeline-area,
.cycle-review-area,
.resource-area,
.event-area,
.effect-area {
  min-width: 0;
}

.effect-area {
  grid-column: 1 / -1;
}

.runtime-review-stack[data-runtime-review-layout='result-check']
  .resource-monitor-panel,
.runtime-review-stack[data-runtime-review-layout='result-check']
  .event-log-panel {
  height: 100%;
}

.runtime-review-stack[data-runtime-review-layout='result-check'] .event-area {
  align-self: stretch;
}

.side-stack {
  position: fixed;
  top: 108px;
  right: 10px;
  bottom: 10px;
  z-index: 70;
  display: grid;
  box-sizing: border-box;
  width: min(var(--workbench-right-panel-width, 340px), calc(100vw - 24px));
  min-width: 280px;
  min-height: 0;
  grid-template-rows: auto minmax(0, 1fr);
  overflow: hidden;
  border: 1px solid rgba(121, 199, 185, 0.28);
  border-radius: 4px;
  background: rgba(15, 21, 26, 0.98);
  box-shadow: -18px 20px 50px rgba(0, 0, 0, 0.46);
}

.side-stack-header {
  position: relative;
  z-index: 3;
  display: grid;
  box-sizing: border-box;
  min-height: 48px;
  grid-template-columns: minmax(0, 1fr) 32px;
  align-items: center;
  gap: 10px;
  padding: 7px 8px 7px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  background: #0f151a;
}

.side-stack-tabs {
  display: flex;
  grid-column: 1 / -1;
  min-width: 0;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: none;
}

.side-stack-tabs::-webkit-scrollbar {
  display: none;
}

.side-stack-tabs button {
  width: auto;
  height: 26px;
  flex: 0 0 auto;
  padding: 0 8px;
  border-color: transparent;
  background: transparent;
  color: #7f8b93;
  font-size: 11px;
  font-weight: 700;
}

.side-stack-tabs button[data-active='true'] {
  border-color: rgba(121, 199, 185, 0.34);
  background: rgba(121, 199, 185, 0.13);
  color: #dff9f3;
}

.side-stack-header > div {
  display: grid;
  min-width: 0;
  gap: 2px;
}

.side-stack-header span {
  color: #6f7e87;
  font-size: 9px;
  font-weight: 800;
}

.side-stack-header strong {
  overflow: hidden;
  color: #eef7f5;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.side-stack-header button {
  display: grid;
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  place-items: center;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 3px;
  background: #1b2329;
  color: #cbd5da;
  cursor: pointer;
  touch-action: manipulation;
}

.side-stack-header svg {
  width: 13px;
  height: 13px;
}

.side-stack-scroll {
  display: grid;
  min-width: 0;
  min-height: 0;
  align-content: start;
  gap: 10px;
  padding: 0 8px 10px;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.workspace-resizer {
  position: relative;
  min-width: 0;
  cursor: ew-resize;
  touch-action: none;
}

.workspace-resizer-left {
  grid-area: left-resizer;
}

.workspace-resizer-right {
  grid-area: right-resizer;
  display: none;
}

.workspace-resizer::before {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1px;
  content: '';
  background: #323d44;
  transform: translateX(-50%);
}

.workspace-resizer::after {
  position: absolute;
  inset: 0 3px;
  content: '';
}

.workspace-resizer:hover::before,
.workspace-resizer:focus-visible::before,
.workspace-resizer.active::before {
  width: 2px;
  background: #79c7b9;
}

.workspace-resizer:focus-visible {
  outline: 1px solid #79c7b9;
  outline-offset: -4px;
}

.workbench-grid.layout-left-collapsed {
  grid-template-columns:
    0
    0
    minmax(0, 1fr);
}

.workbench-grid.layout-left-collapsed.layout-right-collapsed {
  grid-template-columns: 0 0 minmax(0, 1fr);
}

.workbench-grid.layout-left-collapsed .action-library {
  visibility: hidden;
  pointer-events: none;
}

.workbench-grid.layout-left-collapsed .workspace-resizer-left {
  display: none;
}

.png-export-surface {
  position: fixed;
  top: 0;
  left: -20000px;
  z-index: -1000;
  width: 1600px;
  padding: 24px;
  pointer-events: none;
  color: #ffffff;
  background: #14181d;
}

.png-export-header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 32px;
  padding: 0 4px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}

.png-export-header span,
.png-export-header dt {
  color: #79c7b9;
  font-size: 12px;
  font-weight: 700;
}

.png-export-header h2 {
  margin: 5px 0 0;
  font-size: 24px;
  line-height: 1.25;
}

.png-export-header dl {
  display: grid;
  grid-template-columns: repeat(4, minmax(90px, auto));
  gap: 18px;
  margin: 0;
}

.png-export-header dl div {
  display: grid;
  gap: 4px;
}

.png-export-header dd {
  margin: 0;
  color: #ffffff;
  font-size: 14px;
  font-weight: 700;
}

.png-export-timeline {
  margin-top: 20px;
}

.png-export-surface :deep(.timeline-tools),
.png-export-surface :deep(.candidate-toggle-group),
.png-export-surface :deep(.candidate-scope-group),
.png-export-surface :deep(.action-result-edit-button),
.png-export-surface :deep(.timeline-action-result-edit-button),
.png-export-surface :deep(.resize-handle) {
  display: none;
}

@media (max-width: 1320px) {
  .runtime-review-stack {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 1180px) {
  .workbench-grid {
    grid-template-columns:
      minmax(220px, var(--workbench-left-panel-width, 260px))
      minmax(0, 1fr);
    grid-template-areas:
      'mainflow mainflow'
      'actions review';
    column-gap: 10px;
  }

  .workbench-grid.layout-left-collapsed,
  .workbench-grid.layout-left-collapsed.layout-right-collapsed {
    grid-template-columns: 0 minmax(0, 1fr);
  }

  .workbench-grid.layout-right-collapsed {
    grid-template-areas:
      'mainflow mainflow'
      'actions review';
  }

  .workspace-resizer {
    display: none;
  }
}

@media (max-width: 760px) {
  .top-nav {
    align-items: center;
    flex-direction: row;
    padding: 7px 8px;
    overflow: hidden;
  }

  .nav-side {
    flex: 1;
    justify-content: flex-end;
    overflow-x: auto;
  }

  .nav-actions {
    justify-content: flex-end;
  }

  .workbench-brand span,
  .draft-status {
    display: none;
  }

  .project-menu-panel {
    position: fixed;
    top: 48px;
    right: 8px;
  }

  .workbench-grid,
  .workbench-grid.layout-left-collapsed,
  .workbench-grid.layout-right-collapsed,
  .workbench-grid.layout-left-collapsed.layout-right-collapsed {
    grid-template-columns: 1fr;
    grid-template-areas:
      'mainflow'
      'review'
      'actions';
    padding: 6px;
  }

  .workbench-grid:has(> .action-library.fragment-mode) {
    grid-template-areas:
      'actions'
      'mainflow'
      'review';
  }

  .timeline-area {
    height: calc(100dvh - 112px);
    min-height: 660px;
  }

  .workbench-grid.layout-left-collapsed .action-library {
    visibility: visible;
    pointer-events: auto;
  }

  .action-library {
    position: static;
    max-height: none;
    overflow: visible;
  }

  .side-stack {
    top: auto;
    right: 6px;
    bottom: 6px;
    left: 6px;
    width: auto;
    min-width: 0;
    max-height: 72vh;
  }

  .runtime-review-stack[data-runtime-review-layout='result-check'] {
    grid-template-columns: 1fr;
  }
}
.cn-planning-workspace .cn-configuration { grid-area: review; }
.cn-planning-workspace .cn-inspector-content { display: grid; gap: 12px; min-width: 0; }
@media (max-width: 760px) {
  .cn-planning-workspace.workbench-grid { grid-template-areas: 'actions' 'mainflow' 'review'; }
}
.cn-compact-workbench {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  min-height: 560px;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--f-sans);
}
.cn-compact-workbench .top-nav {
  flex: none;
  min-height: 57px;
  padding: 0 14px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
}
.cn-compact-workbench .workbench-brand {
  font-family: var(--f-display);
  color: var(--ink);
  gap: 8px;
}
.cn-compact-workbench .workbench-brand-title {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.cn-compact-workbench .cn-nav-version-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border: 1px solid color-mix(in srgb, var(--mark) 36%, var(--line-strong));
  border-radius: 999px;
  background: var(--mark-soft);
  color: var(--mark);
  font-family: var(--f-mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.cn-unified-subbar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  min-height: 40px;
  padding: 4px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
}
@media (max-width: 1279px) {
  .cn-unified-subbar {
    gap: 5px 8px;
    padding: 4px 10px;
  }
}
@media (max-width: 767px) {
  .cn-unified-subbar {
    padding: 4px 8px;
    gap: 4px 6px;
  }
  .cn-compact-workbench .cn-nav-version-badge {
    display: none;
  }
}
.cn-compact-workbench .nav-icon {
  color: var(--mark);
}
.cn-compact-workbench .draft-status {
  color: var(--muted);
}
.cn-compact-workbench .nav-button {
  white-space: nowrap;
  border-color: var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
}
.cn-compact-workbench .nav-button:hover:not(:disabled) {
  border-color: var(--focus);
  background: var(--wash);
  color: var(--ink);
  filter: none;
}
.cn-compact-workbench .nav-button.active {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
}
.cn-compact-workbench .nav-button.run-command {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--on-accent);
}
.cn-compact-workbench .nav-button.run-command:hover:not(:disabled) {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--on-accent);
  filter: brightness(1.06);
}
.cn-compact-workbench .project-menu summary {
  border-color: var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  white-space: nowrap;
}
.cn-compact-workbench .project-menu[open] summary,
.cn-compact-workbench .project-menu summary:hover {
  border-color: var(--focus);
  background: var(--wash);
  color: var(--ink);
}
.cn-compact-workbench .project-menu-panel {
  border-color: var(--line-strong);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 8px 24px rgba(42, 40, 37, 0.14);
}
:global([data-theme='dark'] .cn-compact-workbench .project-menu-panel) {
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
}
.cn-compact-workbench .project-menu-panel button {
  color: var(--ink);
}
.cn-compact-workbench .project-menu-panel button:hover,
.cn-compact-workbench .project-menu-panel button:focus-visible {
  border-color: var(--line-strong);
  background: var(--wash);
  color: var(--ink);
}
.cn-compact-workbench .project-menu-status {
  border-top-color: var(--line);
  color: var(--muted);
}
.cn-compact-workbench .project-menu-status span {
  color: var(--muted);
}
.cn-compact-workbench .workspace-resizer::before {
  background: var(--line);
}
.cn-compact-workbench .workspace-resizer:hover::before,
.cn-compact-workbench .workspace-resizer:focus-visible::before,
.cn-compact-workbench .workspace-resizer.active::before {
  background: var(--focus);
}
.cn-compact-workbench .workspace-resizer:focus-visible {
  outline: 1px solid var(--focus);
}
.cn-compact-workbench .workbench-grid {
  --cn-library-width: min(24vw, var(--workbench-left-panel-width));
  --cn-resizer-width: 7px;
  flex: 1;
  min-height: 0;
  grid-template-columns: var(--cn-library-width) var(--cn-resizer-width) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  grid-template-areas: 'actions left-resizer mainflow';
  gap: 6px 0;
  padding: 6px 10px;
  background: var(--bg);
}
.cn-compact-workbench .workbench-grid.has-right-analysis {
  grid-template-columns: var(--cn-library-width) var(--cn-resizer-width) minmax(0, 1fr) 394px;
  grid-template-areas: 'actions left-resizer mainflow analysis';
  column-gap: 0;
}
.cn-compact-workbench .workbench-grid.layout-left-collapsed,
.cn-compact-workbench .workbench-grid.no-actors { --cn-library-width: 0px; --cn-resizer-width: 0px; }
.cn-compact-workbench .layout-left-collapsed .action-library { display: none; }
.cn-right-analysis-column {
  grid-area: analysis;
  box-sizing: border-box;
  width: 394px;
  padding-inline-start: 10px;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.cn-right-analysis-column > :deep(.cn-right-analysis-panel) {
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) var(--surface);
}
.cn-mobile-only-curves,
.cn-right-analysis-column > :deep(.cn-mobile-only-curves) {
  display: none;
}
.cn-mobile-team-pane {
  display: none;
}
.cn-scenario-tools { display: flex; align-items: center; gap: 6px; min-width: 0; margin-inline-start: auto; }
.cn-tool-button {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 3px 9px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
}
.cn-tool-button:disabled { opacity: .45; cursor: default; }
.cn-tool-button:hover:not(:disabled),
.cn-tool-button[aria-pressed='true'],
.cn-tool-button[aria-expanded='true'] {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
}
.cn-compact-workbench .cn-review-control {
  border-color: var(--line-strong);
  background: var(--surface);
  color: var(--ink);
}
.cn-compact-workbench .cn-review-control[aria-pressed='true'],
.cn-compact-workbench .cn-review-control:hover:not(:disabled) {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
}
.cn-compact-workbench .cn-review-status { color: var(--muted); }
.cn-compact-workbench .cn-tool-button:focus-visible, .cn-review-control:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }
.cn-target-command { max-width: 220px; }
.cn-target-command span { overflow: hidden; text-overflow: ellipsis; }
.cn-target-command svg { flex-shrink: 0; }
.cn-compact-workbench .action-library {
  position: relative;
  top: auto;
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: none;
  overflow: hidden;
  align-self: stretch;
  border-color: var(--line);
  background: var(--surface);
  color: var(--ink);
}
.cn-compact-workbench .primary-flow { display: flex; flex-direction: column; gap: 6px; height: 100%; min-height: 0; min-width: 0; }
.cn-compact-workbench .timeline-area { height: auto; min-height: 0; flex: 1 1 auto; }
.cn-compact-workbench .cn-axis-footer {
  flex: 0 0 auto;
  display: flex;
  gap: 4px 10px;
  align-items: center;
  flex-wrap: wrap;
  min-height: 30px;
  min-width: 0;
  padding: 3px 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
}
.cn-captured-axis-footer-status {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid var(--focus);
  border-radius: var(--r-pill);
  background: var(--focus-soft);
  color: var(--ink);
  font-size: 11px;
  font-weight: 600;
}
.cn-compact-workbench .cn-timeline-status { margin: 0; margin-inline-end: auto; color: var(--muted); }
.cn-compact-workbench .cn-timeline-status[data-status='blocked'] { color: var(--warn); }
.cn-compact-workbench .cn-source-info { color: var(--muted); }
.cn-compact-workbench .cn-planning-workspace select,
.cn-compact-workbench select {
  border-color: var(--line-field);
  background: var(--surface);
  color: var(--ink);
}
.cn-compact-workbench select option {
  background: var(--surface);
  color: var(--ink);
}
.cn-action-counts {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-pill);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.cn-combat-report-sync-banner {
  position: fixed;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 4200;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  max-width: min(720px, calc(100vw - 24px));
  padding: 8px 14px;
  border: 1px solid var(--line-strong, #3b464e);
  border-radius: var(--r-card, 6px);
  background: var(--surface, #151a1f);
  color: var(--ink, #edf2f4);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  font-size: 12px;
  font-weight: 600;
}
.cn-combat-report-sync-banner.is-error {
  border-color: var(--mark, #c23b3d);
  background: var(--mark-soft, #4b2024);
  color: var(--mark, #ffd6d9);
}
.cn-combat-report-sync-banner.is-stale {
  border-color: var(--warn, #d29a65);
  background: var(--warn-soft, #3d2f22);
  color: var(--ink, #ffdbb4);
}
.cn-sync-retry-btn {
  padding: 3px 9px;
  border: 1px solid currentColor;
  border-radius: var(--r-btn, 4px);
  background: transparent;
  color: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.cn-sync-retry-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.cn-axis-footer .cn-append-status { display: inline-flex; align-items: center; gap: 4px; color: var(--focus); }
.cn-axis-footer .cn-append-status button { min-height: 24px; padding-inline: 6px; }
.cn-selected-label { max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink); font-weight: 600; }
.cn-team-notice { margin: 0; color: var(--warn); }
.cn-planning-action-notice {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: min(560px, 100%);
  padding: 2px 8px;
  border-radius: var(--r-btn);
  border: 1px solid color-mix(in srgb, var(--warn) 42%, transparent);
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.35;
}
.cn-planning-action-notice-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cn-planning-action-notice-close {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: var(--r-btn);
  background: transparent;
  color: inherit;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}
.cn-planning-action-notice-close:hover {
  background: color-mix(in srgb, var(--warn) 16%, transparent);
}
.cn-compact-workbench .cn-planning-time-edit { display: inline-flex; gap: 5px; align-items: center; white-space: nowrap; color: var(--muted); }
.cn-compact-workbench .cn-charge-tier-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px;
}
.cn-compact-workbench .cn-charge-tier-chip {
  height: 22px;
  padding: 0 6px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}
.cn-compact-workbench .cn-charge-tier-chip:hover:not(:disabled) {
  border-color: var(--ink);
}
.cn-compact-workbench .cn-charge-tier-chip.is-active {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
}
.cn-compact-workbench .cn-charge-tier-chip:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.cn-compact-workbench .cn-planning-time-edit input {
  width: 68px;
  padding: 2px 5px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-ctl);
  background: var(--panel);
  color: var(--ink);
  font: inherit;
  font-variant-numeric: tabular-nums;
}
.cn-selection-command { min-height: 26px; min-width: 28px; padding-inline: 5px; }
.cn-delete-command:hover:not(:disabled) { color: var(--mark); border-color: var(--mark); background: var(--mark-soft); }
.cn-compact-workbench .cn-configuration {
  position: fixed;
  z-index: 40;
  inset: 57px 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 0;
  width: min(440px, 100vw);
  min-height: 0;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-left: 1px solid var(--line-strong);
  border-radius: 0;
  background: var(--surface);
  color: var(--ink);
  box-shadow: -8px 0 28px rgba(0, 0, 0, 0.22);
}
.cn-compact-workbench .cn-configuration.cn-drawer-card-mode {
  background: transparent;
}
.cn-inspector-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font-size: 14px;
}
.cn-inspector-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}
.cn-compact-workbench .cn-inspector-content {
  align-content: start;
  gap: 10px;
  min-height: 0;
  padding: 12px;
  overflow: auto;
  overscroll-behavior: contain;
}
.cn-compact-workbench .cn-inspector-content .cn-team-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.cn-compact-workbench .cn-inspector-content .cn-team-fields > :first-child { grid-column: 1 / -1; }
.cn-compact-workbench .cn-inspector-content input, .cn-compact-workbench .cn-inspector-content select { min-width: 0; max-width: 100%; }
.cn-compact-workbench .cn-inspector-content select option { background: var(--surface); color: var(--ink); }
.cn-compact-workbench .cn-review-status { padding: 3px 8px; }
.cn-axis-issues {
  flex: none;
  max-height: 18vh;
  overflow-y: auto;
  padding: 6px 10px;
  border-left: 3px solid var(--warn);
  border-radius: var(--r-ctl);
  background: var(--warn-soft);
  color: var(--ink);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.cn-axis-conflict { display: flex; align-items: center; gap: 8px; }
.cn-axis-conflict strong { margin-right: 4px; font-weight: 600; }
.cn-axis-issues p { margin: 0; }
.cn-conflict-command {
  flex: none;
  min-height: 26px;
  color: var(--warn);
  border-color: var(--warn);
  background: var(--surface);
}
.cn-conflict-command span { font-variant-numeric: tabular-nums; }
.cn-review-layer-menu { position: relative; }
.cn-review-layer-menu > summary { list-style: none; min-height: 24px; }
.cn-review-layer-menu > summary::-webkit-details-marker { display: none; }
.cn-review-layer-options {
  position: absolute;
  z-index: 16;
  top: calc(100% + 5px);
  left: 0;
  display: grid;
  gap: 8px;
  min-width: 166px;
  max-height: min(320px, 44dvh);
  overflow: auto;
  padding: 9px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card);
  background: var(--surface);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22);
  color: var(--ink);
  font-size: 12px;
}
.cn-review-layer-options label { display: flex; align-items: center; gap: 6px; }
.cn-review-layer-options label, .cn-review-layer-options summary { cursor: pointer; }
.cn-review-layer-options ul { margin: 6px 0 0; padding-inline-start: 18px; }

@media (max-width: 1239px) {
  .cn-compact-workbench .workbench-grid.has-right-analysis {
    grid-template-columns: var(--cn-library-width) var(--cn-resizer-width) minmax(0, 1fr);
    grid-template-areas: 'actions left-resizer mainflow';
  }
  .cn-right-analysis-column {
    display: none;
  }
}

@media (min-width: 900px) and (max-width: 1180px) {
  .cn-compact-workbench .workspace-resizer-left { display: block; }
  .cn-compact-workbench .layout-left-collapsed .workspace-resizer-left { display: none; }
}

@media (max-width: 899px) {
  .cn-compact-workbench .workbench-grid,
  .cn-compact-workbench .workbench-grid.has-right-analysis {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas: 'actions' 'mainflow';
    padding: 6px;
  }
  .cn-compact-workbench .action-library { height: auto; max-height: min(220px, 27dvh); overflow: auto; }
  .cn-compact-workbench .workspace-resizer-left { display: none; }
  .cn-compact-workbench .workbench-grid.no-actors,
  .cn-compact-workbench .workbench-grid.layout-left-collapsed {
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: 'mainflow';
  }
}

@media (max-width: 767px) {
  .cn-compact-workbench {
    padding-bottom: 50px;
  }
  .cn-compact-workbench .workbench-grid,
  .cn-compact-workbench .workbench-grid.has-right-analysis {
    gap: 4px 0;
    padding: 4px 6px;
  }
  .cn-compact-workbench .primary-flow {
    gap: 4px;
  }
  .cn-compact-workbench .cn-axis-footer {
    min-height: 26px;
    padding: 2px 8px;
  }
  .cn-compact-workbench .top-nav {
    min-height: 48px;
    padding: 4px 8px;
  }
  .cn-compact-workbench[data-cn-mobile-tab='timeline'] :deep(.scenario-bar),
  .cn-compact-workbench[data-cn-mobile-tab='report'] :deep(.scenario-bar) {
    display: none;
  }
  .cn-compact-workbench[data-cn-mobile-tab='team'] .cn-scenario-tools {
    display: none;
  }
  .cn-compact-workbench[data-cn-mobile-tab='timeline'] .action-library {
    max-height: none;
    overflow: visible;
  }
  .cn-compact-workbench .project-menu > summary {
    min-width: 36px;
    width: 36px;
    height: 36px;
    padding: 0;
    justify-content: center;
  }
  .cn-compact-workbench .project-menu > summary span,
  .cn-compact-workbench .project-menu > summary .menu-chevron {
    display: none;
  }
  .cn-compact-workbench .cn-theme-toggle span:last-child {
    display: none;
  }
  .cn-captured-axis-footer-status {
    flex-basis: 100%;
    order: 3;
  }
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='team'] .primary-flow,
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='team'] .action-library,
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='team'] .cn-right-analysis-column {
    display: none;
  }
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='team'] {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: 'mobile-pane';
  }
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='team'] .cn-mobile-team-pane {
    grid-area: mobile-pane;
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    overflow: auto;
  }
  .cn-mobile-team-header {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--line);
    border-radius: var(--r-card);
    background: var(--surface);
  }
  .cn-mobile-team-quick-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='report'] .primary-flow,
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='report'] .action-library,
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='report'] .cn-mobile-team-pane {
    display: none;
  }
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='report'] {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: 'analysis';
  }
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='report'] .cn-right-analysis-column {
    display: flex;
    width: 100%;
    padding-inline-start: 0;
    overflow-y: auto;
  }
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='report'] .cn-right-analysis-column > :deep(.cn-right-analysis-panel) {
    flex: 0 0 auto;
    height: auto;
    overflow-y: visible;
  }
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='report'] .cn-mobile-only-curves,
  .cn-compact-workbench .workbench-grid[data-cn-mobile-tab='report'] .cn-right-analysis-column > :deep(.cn-mobile-only-curves) {
    display: flex;
  }
  .cn-compact-workbench .cn-configuration {
    inset: 0;
    width: 100vw;
    max-height: 100dvh;
    border-left: 0;
  }
}

@media (max-width: 640px) {
  .cn-selection-command, .cn-conflict-command { min-height: 32px; min-width: 32px; }
  .cn-axis-issues + .cn-axis-footer .cn-timeline-status[data-status='blocked'] { display: none; }
  .cn-compact-workbench .cn-axis-footer { column-gap: 6px; }
  .cn-compact-workbench .cn-planning-time-edit input { width: 58px; }
  .cn-scenario-tools { width: 100%; margin-inline-start: 0; }
  .cn-scenario-tools .boss-release { margin-inline-start: auto; }
  .cn-scenario-tools .cn-target-command { max-width: min(180px, calc(100vw - 205px)); }
}
.cn-library-collapse-btn {
  margin-left: auto;
  width: 24px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}
.cn-library-collapse-btn:hover {
  border-color: var(--focus);
  color: var(--ink);
}
.cn-library-expand-btn {
  align-self: flex-start;
  min-height: 26px;
  padding: 2px 8px;
}
.cn-switch-settings-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 12px;
  cursor: pointer;
}
.cn-switch-settings-btn:hover,
.cn-switch-settings-btn[aria-expanded='true'] {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
}
.cn-library-target-btn {
  width: 100%;
  justify-content: flex-start;
}
.cn-library-target-btn span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.cn-kibo-picker-host {
  position: absolute;
  inset: 0;
  display: block;
}
.cn-kibo-picker-host .cn-entity-picker-trigger {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.cn-kibo-picker-host .cn-entity-picker-trigger:disabled {
  cursor: default;
}
.cn-kibo-picker-host .cn-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
  pointer-events: none;
}
</style>
