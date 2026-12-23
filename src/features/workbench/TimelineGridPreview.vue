<template>
  <section
    ref="timelinePanelRef"
    class="panel timeline-panel"
    :class="{
      'timeline-export-mode': exportMode,
      'cn-live-drag': planningMode && (dragState?.moved || planningPreview?.active),
      'compact-planning': compactPlanning,
      'cn-density-compact': compactPlanning && cnTrackDensity === 'compact',
      'cn-buffs-hidden': compactPlanning && !cnOverlayLayers?.buffs,
    }"
    :style="compactPlanning ? { '--cn-scale-right-gutter': `${compactScaleRightGutterPx}px` } : undefined"
    :data-cn-track-density="compactPlanning ? cnTrackDensity : undefined"
    :data-planning-preview-status="planningPreview?.status ?? 'idle'"
    :data-flow-selected-action-id="flowSelectedActionId"
    :data-action-relation-count="actionRelations.length"
    :data-cycle-boundary-count="cycleBoundaries.length"
    :data-selected-cycle-boundary-id="selectedCycleBoundaryId"
    :data-effect-interval-count="effectIntervals.length"
    :data-tuning-mark-track-count="
      tuningMarkCurveProjection.visibleTracks.length
    "
    :data-selected-effect-interval-id="selectedEffectIntervalId"
    :data-box-selection-mode="boxSelectionMode ? 'true' : 'false'"
    :data-flow-selected-state-curve-point-id="flowSelectedStateCurvePointId"
    :data-flow-runtime-focus-source="flowRuntimeFocusSource"
    :data-cursor-frame-index="timelineCursor.frameIndex"
    :data-cursor-time-ms="timelineCursor.timeMs"
    :data-duration-ms="durationMs"
    :data-playback-running="playbackRunning ? 'true' : 'false'"
    :data-playback-rate="playbackRate"
    :data-playback-range-mode="playbackRangeMode"
    :data-controlled-actor-id="controlledActorAtCursor?.actorId ?? ''"
    :data-action-placement-mode="actionPlacementMode"
    :data-action-placement-status="actionPlacementProposal?.status ?? ''"
    :data-action-placement-preview-active="
      actionPlacementPreview?.active ? 'true' : 'false'
    "
    data-testid="workbench-timeline-grid-preview"
  >
    <div class="panel-title">
      <Clock class="panel-icon" />
      <h2>时间轴</h2>
      <div class="timeline-tools">
        <slot v-if="compactPlanning" name="review-controls" />
        <div
          v-if="!compactPlanning"
          class="timeline-placement-mode"
          role="group"
          aria-label="排轴模式"
          data-testid="workbench-action-placement-mode"
        >
          <button
            v-for="option in actionPlacementModeOptions"
            :key="option.key"
            type="button"
            :class="{ active: actionPlacementMode === option.key }"
            :aria-pressed="actionPlacementMode === option.key"
            :disabled="planningMode && option.key !== 'free'"
            :data-mode="option.key"
            data-testid="workbench-action-placement-mode-option"
            :data-cn-tooltip="option.title || undefined"
            @click="$emit('update-action-placement-mode', option.key)"
          >
            {{ option.label }}
          </button>
        </div>
        <details v-if="!compactPlanning" class="timeline-entry-palette">
          <summary
            data-testid="workbench-timeline-entry-palette-toggle"
            data-cn-tooltip="编排素材"
          >
            <Plus class="control-icon" />
            <span>编排</span>
          </summary>
          <div
            class="timeline-entry-palette-menu"
            data-testid="workbench-timeline-entry-palette"
          >
            <button
              v-for="entry in timelineEntryCatalog"
              :key="`${entry.type}-${entry.skillId ?? entry.eventType ?? 'entry'}`"
              type="button"
              draggable="true"
              :data-entry-type="entry.type"
              data-testid="workbench-timeline-entry-source"
              @dragstart="beginTimelineShelfEntryDrag($event, entry)"
              @dragend="endTimelineShelfEntryDrag"
              @click="insertTimelineShelfEntry(entry)"
            >
              <i :class="`type-${entry.type}`" />
              <span>{{ entry.label }}</span>
            </button>
          </div>
        </details>
        <button
          class="icon-control"
          :class="{ active: boxSelectionMode }"
          type="button"
          data-testid="workbench-timeline-box-select-toggle"
          aria-label="框选动作"
          :aria-pressed="boxSelectionMode"
          aria-keyshortcuts="Control+B Meta+B"
          data-cn-tooltip="框选动作"
          @click="$emit('toggle-box-selection-mode')"
        >
          <Aim class="control-icon" />
        </button>
        <button
          v-if="!compactPlanning"
          class="icon-control"
          type="button"
          data-testid="workbench-timeline-create-relations"
          aria-label="连接所选动作"
          data-cn-tooltip="按时间顺序连接所选动作"
          :disabled="selectedActionIds.length < 2"
          @click="$emit('create-action-relations')"
        >
          <Connection class="control-icon" />
        </button>
        <div
          class="timeline-playback-controls"
          :data-running="playbackRunning ? 'true' : 'false'"
          :data-range-mode="playbackRangeMode"
          :data-range-start-frame="playbackRange.startFrame"
          :data-range-end-frame="playbackRange.endFrame"
          data-testid="workbench-timeline-playback-controls"
        >
          <button
            class="icon-control"
            type="button"
            data-testid="workbench-timeline-step-backward"
            aria-label="后退一帧"
            data-cn-tooltip="后退一帧"
            @click="$emit('step-timeline-frame', -1)"
          >
            <ArrowLeft class="control-icon" />
          </button>
          <button
            class="icon-control playback-toggle"
            :class="{ active: playbackRunning }"
            type="button"
            :aria-label="playbackRunning ? '暂停' : '播放'"
            :data-cn-tooltip="playbackRunning ? '暂停' : '播放'"
            :data-running="playbackRunning ? 'true' : 'false'"
            data-testid="workbench-timeline-playback-toggle"
            @click="$emit('toggle-timeline-playback')"
          >
            <VideoPause v-if="playbackRunning" class="control-icon" />
            <VideoPlay v-else class="control-icon" />
          </button>
          <button
            class="icon-control"
            type="button"
            data-testid="workbench-timeline-step-forward"
            aria-label="前进一帧"
            data-cn-tooltip="前进一帧"
            @click="$emit('step-timeline-frame', 1)"
          >
            <ArrowRight class="control-icon" />
          </button>
          <button
            v-if="compactPlanning"
            type="button"
            class="cn-toolbar-pill cn-playback-rate-pill"
            data-testid="cn-playback-rate-pill"
            :aria-label="`播放速度 ${playbackRate}x，点击切换`"
            data-cn-tooltip="点击切换播放速度（0.5x / 1x / 1.5x / 2x）"
            @click="cyclePlaybackRate"
          >
            {{ playbackRate }}x
          </button>
          <select
            :class="compactPlanning ? 'cn-sr-only' : 'playback-rate-select'"
            :tabindex="compactPlanning ? -1 : undefined"
            :value="playbackRate"
            data-testid="workbench-timeline-playback-rate"
            aria-label="播放速度"
            data-cn-tooltip="播放速度"
            @change="$emit('update-playback-rate', $event.target.value)"
          >
            <option :value="0.5">0.5x</option>
            <option :value="1">1x</option>
            <option :value="1.5">1.5x</option>
            <option :value="2">2x</option>
          </select>
          <div
            v-if="cycleBoundaries.length"
            class="playback-range-mode"
            role="group"
            aria-label="播放范围"
          >
            <button
              v-for="option in playbackRangeModeOptions"
              :key="option.key"
              type="button"
              :class="{ active: playbackRangeMode === option.key }"
              :aria-pressed="playbackRangeMode === option.key"
              :data-range-mode="option.key"
              data-testid="workbench-timeline-playback-range-mode"
              @click="$emit('update-playback-range-mode', option.key)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
        <output
          class="timeline-cursor-readout"
          :data-frame-index="timelineCursor.frameIndex"
          :data-time-ms="timelineCursor.timeMs"
          data-testid="workbench-timeline-cursor-readout"
        >
          {{ timelineCursor.frameIndex }}F ·
          {{ formatFrameTime(timelineCursor.timeMs) }}
        </output>
        <output
          class="controlled-actor-readout"
          :data-actor-id="controlledActorAtCursor?.actorId ?? ''"
          :data-character-id="controlledActorAtCursor?.characterId ?? ''"
          data-testid="workbench-controlled-actor-readout"
        >
          {{ planningMode && !compactPlanning ? `观察 · ${actors.map(actor=>actor.name).join('、')||'请选择角色'}` : `前台 · ${controlledActorAtCursor?.actorName ?? '未配置'}` }}
        </output>
        <div v-if="compactPlanning" ref="durationPillWrapRef" class="cn-duration-popover-wrap">
          <button
            type="button"
            class="cn-toolbar-pill cn-duration-pill"
            data-testid="cn-duration-pill"
            aria-haspopup="listbox"
            :aria-expanded="durationPopoverOpen"
            :aria-label="`时间轴总时长 ${currentDurationLabel}`"
            data-cn-tooltip="选择时间轴总时长"
            @click.stop="toggleDurationPopover"
          >
            <span class="cn-pill-prefix">轴长</span>
            <strong>{{ currentDurationLabel }}</strong>
            <span class="cn-pill-caret" aria-hidden="true">▾</span>
          </button>
          <div
            v-if="durationPopoverOpen"
            class="cn-duration-popover"
            role="listbox"
            aria-label="时间轴总时长选项"
            data-testid="cn-duration-popover"
            @click.stop
          >
            <button
              v-for="option in timelineDurationOptions"
              :key="option.value"
              type="button"
              role="option"
              class="cn-duration-option"
              :class="{ active: Number(option.value) === Number(durationMs) }"
              :aria-selected="Number(option.value) === Number(durationMs)"
              :data-testid="`cn-duration-option-${option.value}`"
              @click="selectTimelineDurationOption(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
          <select
            class="cn-sr-only"
            tabindex="-1"
            :value="durationMs"
            data-testid="workbench-timeline-duration-select"
            aria-label="时间轴总时长"
            @change="handleTimelineDurationChange"
          >
            <option
              v-for="option in timelineDurationOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </div>
        <label v-else class="timeline-duration-control">
          <span>轴长</span>
          <select
            :value="durationMs"
            data-testid="workbench-timeline-duration-select"
            aria-label="时间轴总时长"
            data-cn-tooltip="时间轴总时长"
            @change="handleTimelineDurationChange"
          >
            <option
              v-for="option in timelineDurationOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </label>
        <div class="timeline-zoom-controls">
        <button
          class="icon-control"
          type="button"
          data-testid="workbench-timeline-zoom-out"
          aria-label="缩小时间轴"
          @click="setTimelineZoom(timelineZoom - ZOOM_STEP)"
        >
          <Minus class="control-icon" />
        </button>
        <input
          class="zoom-slider"
          data-testid="workbench-timeline-zoom-input"
          type="range"
          :min="planningMode ? 0.5 : MIN_ZOOM"
          :max="planningMode ? 12 : MAX_ZOOM"
          :step="ZOOM_STEP"
          :value="timelineZoom"
          aria-label="时间轴缩放"
          data-cn-tooltip="Ctrl+滚轮围绕鼠标缩放；Shift+滚轮横向滚动"
          @input="setTimelineZoom($event.target.value)"
        />
        <button
          class="icon-control"
          type="button"
          data-testid="workbench-timeline-zoom-in"
          aria-label="放大时间轴"
          @click="setTimelineZoom(timelineZoom + ZOOM_STEP)"
        >
          <Plus class="control-icon" />
        </button>
        <span class="zoom-value" data-testid="workbench-timeline-zoom-value">{{
          formatZoom(timelineZoom)
        }}</span>
        </div>
        <slot v-if="!compactPlanning" name="review-controls" />
      </div>
    </div>

    <slot name="review-detail" />
    <div v-if="planningMode" class="cn-drag-feedback" :class="[cnDragFeedbackStatus,{'pending-warning':planningPreview?.pendingError}]"
      data-testid="cn-drag-feedback" :data-status="cnDragFeedbackStatus" :data-handoff-snap="activeCnHandoffOverlay?.snapped?.kind || ''" :data-handoff-state="activeCnHandoffState.state || ''" :data-cn-tooltip="(planningPreview?.error || cnLibraryDrag?.placementError) || undefined" role="status">
      <WarningFilled v-if="cnDragFeedbackStatus==='blocked' || cnWrongDropLaneId || dragState?.outOfBounds || activeCnHandoffState.state==='blocked'" aria-hidden="true" />
      <span v-if="dragState?.outOfBounds">已拖出时间轴区域 · 松手将取消还原 · Esc 取消</span>
      <span v-else-if="cnLibraryDrag && !cnLibraryDrag.targetLaneId">{{ cnLibraryDropInstruction }}</span>
      <span v-else-if="cnLibraryDrag?.placementStatus === 'blocked' && cnLibraryDrag?.placementError">当前位置冲突：{{ cnLibraryDrag.placementError }}</span>
      <span v-else-if="activeCnHandoffOverlay?.snapped">{{ formatCnHandoffSnapBanner(activeCnHandoffOverlay.snapped) }}</span>
      <span v-else-if="activeCnHandoffState.state === 'blocked'">{{ activeCnHandoffState.bannerText }}</span>
      <span v-else-if="activeCnHandoffState.state === 'unverified'">{{ activeCnHandoffState.bannerText }}</span>
      <span v-else-if="activeCnHandoffOverlay?.altDisabled && activeCnHandoffOverlay.ruler.markers.length">Alt 已解除衔接微磁吸 · 自由 20ms 网格对齐 · Esc 取消</span>
      <span v-else>{{ planningPreview?.status==='blocked' ? `当前位置冲突：${planningPreview.error}` :
        planningPreview?.pendingError ? `正在确认当前位置 · 上次检查：${planningPreview.pendingError}` :
        planningPreview?.status==='running' ? '拖动预览 · 执行时长与冲突正在确认' :
        planningPreview?.status==='ready' ? '拖动中 · 当前占轴已更新，未发现执行冲突' :
        cnLibraryDrag ? '松开放置 · Esc 取消' : '拖动时实时预览占轴与冲突 · Esc 取消' }}</span>
    </div>
    <div
      class="timeline-scale"
      :style="{ '--timestop-ruler-rows': timeStopRuler.rows }"
    >
      <div class="scale-spacer">
        <button
          v-if="showOperationAxis"
          type="button"
          class="scale-operation-label"
          data-testid="workbench-timeline-operation-legend"
          aria-haspopup="dialog"
          :aria-expanded="operationAxisRef?.isPopoverOpen ? 'true' : 'false'"
          aria-label="按键图例（左击、长按、右击），点击查看完整输入列表"
          data-cn-tooltip="按键图例（左击 / 长按 / 右击）· 点击展开完整输入列表"
          @click.stop="openOperationAxisLegendPopover"
        >
          <span class="scale-operation-legend" aria-hidden="true">
            <svg class="scale-legend-mouse" width="10" height="13" viewBox="0 0 13 16" aria-hidden="true">
              <rect x="0.5" y="0.5" width="12" height="15" rx="4" ry="4" fill="var(--surface)" stroke="var(--muted)" stroke-width="1" />
              <path d="M4.5 1 H6 V6 H1 V4.5 A3.5 3.5 0 0 1 4.5 1 Z" fill="var(--ink)" />
              <line x1="6.5" y1="1" x2="6.5" y2="6.5" stroke="var(--muted)" stroke-width="1" />
              <line x1="1" y1="6.5" x2="12" y2="6.5" stroke="var(--muted)" stroke-width="1" />
            </svg>
            <svg class="scale-legend-mouse" width="10" height="13" viewBox="0 0 13 16" aria-hidden="true">
              <rect x="0.5" y="0.5" width="12" height="15" rx="4" ry="4" fill="var(--surface)" stroke="var(--muted)" stroke-width="1" />
              <path d="M4.5 1 H6 V6 H1 V4.5 A3.5 3.5 0 0 1 4.5 1 Z" fill="var(--ink)" />
              <line x1="6.5" y1="1" x2="6.5" y2="6.5" stroke="var(--muted)" stroke-width="1" />
              <line x1="1" y1="6.5" x2="12" y2="6.5" stroke="var(--muted)" stroke-width="1" />
              <rect x="3.5" y="10" width="6" height="2" rx="0.5" fill="var(--ink)" />
            </svg>
            <svg class="scale-legend-mouse" width="10" height="13" viewBox="0 0 13 16" aria-hidden="true">
              <rect x="0.5" y="0.5" width="12" height="15" rx="4" ry="4" fill="var(--surface)" stroke="var(--muted)" stroke-width="1" />
              <path d="M7 1 H8.5 A3.5 3.5 0 0 1 12 4.5 V6 H7 V1 Z" fill="var(--ink)" />
              <line x1="6.5" y1="1" x2="6.5" y2="6.5" stroke="var(--muted)" stroke-width="1" />
              <line x1="1" y1="6.5" x2="12" y2="6.5" stroke="var(--muted)" stroke-width="1" />
            </svg>
          </span>
          <span>按键</span>
        </button>
        <span class="scale-time-label">时间</span>
      </div>
      <div
        ref="scaleViewportRef"
        class="scale-viewport"
        data-testid="workbench-timeline-scale-viewport"
        @scroll="synchronizeTimelineScroll('scale')"
        @wheel="handleTimelineWheel"
      >
        <TimelineOperationAxis
          v-if="showOperationAxis"
          ref="operationAxisRef"
          :planning-mode="planningMode"
          :compact="true"
          :freeze-height="isOperationAxisHeightFrozen"
          :style="timelineTrackStyle"
          :actions="displayedActions"
          :actors="operationActors"
          :track-width-px="planningMode ? timelineTrackWidthPx : undefined"
          :duration-ms="durationMs"
          :selected-action-id="selectedActionId"
          @select-action="emit('select-action', $event)"
        />
        <div
          class="scale-track"
          :style="timelineTrackStyle"
          data-testid="workbench-timeline-scale-track"
        >
          <span
            v-for="tick in ticks"
            :key="tick.timeMs"
            :style="{ left: `${tick.leftPercent}%` }"
            data-testid="workbench-timeline-scale-tick"
            >{{ tick.label }}</span
          >
          <button v-for="pause in timeStopRuler.labels" :key="pause.clockStartMs" type="button"
            class="cn-timestop-ruler" :class="{
              'is-text-omitted': pause.textHidden,
              'is-live-estimated': pause.livePreviewState === 'estimated',
              'is-live-uncertain': pause.livePreviewState === 'uncertain',
            }"
            :style="pause.labelStyle"
            :data-cn-tooltip="pause.title || undefined" :aria-label="pause.title"
            :data-start-ms="pause.startMs" :data-end-ms="pause.endMs"
            :data-text-omitted="pause.textHidden ? 'true' : undefined"
            :data-live-preview-state="pause.livePreviewState || undefined"
            :data-testid="pause.recorded ? 'cn-recorded-pause' : 'cn-timestop-ruler'"
            @pointerdown.stop @click.stop="selectReviewPoint(pause.reviewIds ?? [], pause.startMs)">
            <span v-if="!pause.textHidden" data-testid="cn-timestop-duration">{{ pause.duration }}s</span>
          </button>
          <i
            class="timeline-scale-cursor"
            :style="timelineCursorStyle"
            data-testid="workbench-timeline-scale-cursor"
          />
        </div>
      </div>
    </div>

    <div
      ref="timelineShellRef"
      class="timeline-shell"
      :class="{
        'is-shell-grow': compactPlanning && (!cnResourceCurves || cnCurvesCollapsed || exportMode),
        'is-lanes-expanded': Boolean(cnExpandedLaneLayout),
      }"
      :data-cn-lanes-expanded="cnExpandedLaneLayout ? 'true' : 'false'"
      data-testid="workbench-timeline-shell"
      @scroll.passive="refreshLibraryDrop"
    >
      <div class="lane-labels">
        <div
          v-for="lane in timelineLanes"
          :key="compactPlanning && lane.identity?.slotId ? `${lane.kind}-${lane.identity.slotId}` : lane.id"
          class="lane-label"
          :class="{
            system: lane.type === 'system',
            enemy: lane.type === 'enemy',
            kibo: lane.type === 'kibo',
            curve: lane.type === 'curve',
            identity: isIdentityLane(lane),
            active: isActiveIdentityLane(lane),
            'controlled-actor': isControlledActorLane(lane),
            'cn-drop-eligible': cnDropLaneIds.has(lane.id),
            'is-empty-kibo': compactPlanning && isEmptyCompactKiboLane(lane),
            'is-reorder-dragging': isCnReorderDraggingLane(lane),
            'is-reorder-drop-before': isCnReorderDropBeforeLane(lane),
            'is-reorder-drop-after': isCnReorderDropAfterLane(lane),
          }"
          :style="[laneRowStyle(lane), laneIdentityStyle(lane)]"
          :data-lane-id="lane.id"
          :data-lane-kind="lane.kind"
          :data-empty-kibo="compactPlanning && isEmptyCompactKiboLane(lane) ? 'true' : undefined"
          :data-reorder-dragging="isCnReorderDraggingLane(lane) ? 'true' : undefined"
          :data-reorder-drop="isCnReorderDropBeforeLane(lane) ? 'before' : (isCnReorderDropAfterLane(lane) ? 'after' : undefined)"
          :data-actor-id="lane.actorId || ''"
          :data-character-id="lane.identity?.characterId || ''"
          :data-team-slot-id="lane.identity?.slotId || ''"
          :data-controlled-actor="
            isControlledActorLane(lane) ? 'true' : 'false'
          "
          :role="isKeyboardIdentityLane(lane) ? 'button' : undefined"
          :tabindex="isKeyboardIdentityLane(lane) ? 0 : undefined"
          :data-cn-tooltip="
            lane.curve
              ? `${lane.detail} · ${formatTopologyCurveLaneValue(lane)}`
              : undefined
          "
          data-testid="workbench-timeline-lane-label"
          @click="handleTimelineLaneLabelClick(lane)"
          @keydown.enter.self.prevent="handleTimelineLaneLabelClick(lane)"
          @keydown.space.self.prevent="handleTimelineLaneLabelClick(lane)"
        >
          <template v-if="lane.kind === 'actor-action' && compactPlanning">
            <CnLaneHeaderControls
              :slot-index="lane.identity?.slotIndex ?? 0"
              :slot-count="cnActorSlotCount"
              :compact="cnTrackDensity === 'compact'"
              :expanded="Boolean(cnExpandedLaneLayout)"
              :character-id="lane.identity?.characterId ?? null"
              :character-name="lane.actorId ? lane.name : ''"
              :level="cnLaneHeaderFor(lane)?.level ?? null"
              :grade="cnLaneHeaderFor(lane)?.grade ?? null"
              :initial-energy="cnLaneHeaderFor(lane)?.initialEnergy ?? 0"
              :max-energy="cnLaneHeaderFor(lane)?.maxEnergy ?? 100"
              :soulessence="cnLaneHeaderFor(lane)?.soulessence ?? null"
              :equipment-slots="cnLaneHeaderFor(lane)?.equipmentSlots ?? []"
              :is-opening-hero="lane.identity?.characterId != null && openingCharacterId != null && Number(lane.identity.characterId) === Number(openingCharacterId)"
              :reorder-disabled="cnReorderDisabled"
              :energy-disabled="cnEnergyDisabled || !lane.actorId"
              :special-resource="cnSpecialResourceForLane(lane)"
              @update-initial-energy="emitCnLaneInitialEnergy(lane, $event)"
              @open-drawer="emitCnLaneOpenDrawer(lane, $event)"
              @open-panel-detail="emit('open-cn-panel-detail', { characterId: Number(lane.identity.characterId), slotIndex: lane.identity.slotIndex }, $event)"
              @open-special-resource="openSpecialResourceModal(lane, $event)"
              @reorder-pointerdown="beginCnSlotReorder(lane.identity?.slotIndex ?? 0, $event)"
              @move-slot="emit('reorder-cn-team-slot', $event)"
            >
              <template #identity>
                <div class="cn-lane-identity-inline">
                  <component
                    :is="$slots['character-picker'] ? 'div' : 'button'"
                    class="lane-avatar lane-avatar-command"
                    :class="{ 'empty-avatar': !lane.actorId }"
                    :type="$slots['character-picker'] ? undefined : 'button'"
                    :data-cn-tooltip="lane.actorId ? `更换${lane.name}` : `为${lane.name}选择角色`"
                    :aria-label="$slots['character-picker'] ? undefined : `更换${lane.name}`"
                    data-testid="workbench-direct-character-picker"
                    @click.stop="!$slots['character-picker'] && openLaneLoadoutPicker(lane, 'character')"
                  >
                    <span aria-hidden="true">{{ lane.identity.initial }}</span>
                    <img
                      v-if="lane.identity.avatarUrl"
                      :key="lane.identity.avatarUrl"
                      :src="lane.identity.avatarUrl"
                      alt=""
                      @error="$event.currentTarget.classList.add('missing')"
                    />
                    <slot name="character-picker" :lane="lane" />
                  </component>
                  <button
                    v-if="lane.actorId"
                    class="lane-identity-copy lane-identity-command"
                    type="button"
                    :data-cn-tooltip="`打开${lane.name}的动作库`"
                    :aria-pressed="isActiveIdentityLane(lane)"
                    @click.stop="selectTimelineLaneIdentity(lane, true)"
                  >
                    <strong>{{ lane.name }}</strong>
                  </button>
                  <span v-else class="lane-empty-name">{{ lane.name }}</span>
                </div>
              </template>
            </CnLaneHeaderControls>
          </template>
          <template v-else-if="lane.kind === 'actor-action'">
            <component
              :is="$slots['character-picker'] ? 'div' : 'button'"
              class="lane-avatar lane-avatar-command"
              :class="{ 'empty-avatar': !lane.actorId }"
              :type="$slots['character-picker'] ? undefined : 'button'"
              :data-cn-tooltip="lane.actorId ? `更换${lane.name}` : `为${lane.name}选择角色`"
              :aria-label="$slots['character-picker'] ? undefined : `更换${lane.name}`"
              data-testid="workbench-direct-character-picker"
              @click.stop="!$slots['character-picker'] && openLaneLoadoutPicker(lane, 'character')"
            >
              <span aria-hidden="true">{{ lane.identity.initial }}</span>
              <img
                v-if="lane.identity.avatarUrl"
                :key="lane.identity.avatarUrl"
                :src="lane.identity.avatarUrl"
                alt=""
                @error="$event.currentTarget.classList.add('missing')"
              />
              <slot name="character-picker" :lane="lane" />
            </component>
            <div v-if="lane.actorId" class="lane-identity-content">
              <button
                class="lane-identity-copy lane-identity-command" type="button"
                :data-cn-tooltip="compactPlanning ? `打开${lane.name}的动作库` : '查看角色详细配置'"
                :aria-pressed="compactPlanning ? isActiveIdentityLane(lane) : undefined"
                @click.stop="selectTimelineLaneIdentity(lane, compactPlanning)"
              >
                <strong>{{ lane.name }}</strong>
                <small v-if="!compactPlanning">{{ lane.identity.role }} · {{ lane.identity.elementName }}</small>
              </button>
              <button v-if="compactPlanning" type="button" class="lane-build-command" data-testid="cn-lane-build"
                :data-cn-tooltip="`${lane.name}培养与配装`" :aria-label="`${lane.name}培养与配装`"
                @click.stop="openLaneLoadoutPicker(lane, 'build')">配装</button>
            </div>
            <span v-else class="lane-empty-name">{{ lane.name }}</span>
            <div v-if="!planningMode" class="lane-loadout-rack">
              <button
                v-for="slot in lane.identity.loadoutSlots"
                :key="slot.key"
                class="lane-loadout-slot"
                :class="{ equipped: slot.selectedId }"
                type="button"
                :data-cn-tooltip="slot.title || undefined"
                :aria-label="slot.title"
                :data-loadout-slot="slot.key"
                :data-selected-id="slot.selectedId || ''"
                data-testid="workbench-direct-loadout-slot"
                @click.stop="openLaneLoadoutPicker(lane, slot.kind, slot)"
              >
                <span aria-hidden="true">{{ slot.initial }}</span>
                <img
                  v-if="slot.iconUrl"
                  :src="slot.iconUrl"
                  alt=""
                  @error="$event.currentTarget.classList.add('missing')"
                />
              </button>
            </div>
            <i class="lane-slot-index">{{ lane.identity.slotLabel }}</i>
          </template>
          <template v-else-if="lane.kind === 'enemy-event'">
            <button
              class="lane-direct-identity"
              type="button"
              data-cn-tooltip="选择敌人"
              data-testid="workbench-direct-enemy-picker"
              @click.stop="openLaneLoadoutPicker(lane, 'enemy')"
            >
              <span class="lane-avatar enemy-avatar" aria-hidden="true">
                <span>{{ lane.identity.initial }}</span>
                <img
                  v-if="lane.identity.iconUrl"
                  :src="lane.identity.iconUrl"
                  alt=""
                  @error="$event.currentTarget.classList.add('missing')"
                />
              </span>
              <span class="lane-identity-copy">
                <strong>{{ lane.name }}</strong>
                <small>{{ lane.detail }}</small>
              </span>
            </button>
          </template>
          <template v-else-if="lane.kind === 'actor-kibo'">
            <component
              :is="$slots['kibo-picker'] ? 'div' : 'button'"
              class="lane-direct-identity lane-kibo-command"
              :type="$slots['kibo-picker'] ? undefined : 'button'"
              :data-cn-tooltip="!$slots['kibo-picker'] ? (planningMode && !compactPlanning ? '定位奇波配置' : '选择奇波') : undefined"
              :data-selected-id="lane.identity?.kiboId || ''"
              :data-testid="!$slots['kibo-picker'] ? 'workbench-direct-kibo-picker' : undefined"
              @click.stop="!$slots['kibo-picker'] && openLaneLoadoutPicker(lane, 'kibo')"
            >
              <span class="lane-kibo-icon" :aria-hidden="$slots['kibo-picker'] ? undefined : true"
                :class="{ 'empty-avatar': $slots['kibo-picker'] && !lane.identity.kiboId }"
                :data-cn-tooltip="$slots['kibo-picker'] ? (lane.actorId ? '更换奇波' : '先选择同组角色') : undefined">
                <span aria-hidden="true">{{ compactPlanning ? (lane.identity.kiboId ? lane.identity.kiboName[0] : '+') : '奇' }}</span>
                <img
                  v-if="lane.identity.kiboIconUrl"
                  :key="lane.identity.kiboIconUrl"
                  :src="lane.identity.kiboIconUrl"
                  alt=""
                  @error="$event.currentTarget.classList.add('missing')"
                />
                <slot name="kibo-picker" :lane="lane" />
              </span>
              <component :is="$slots['kibo-picker'] ? 'button' : 'span'" class="lane-subtrack-copy"
                :type="$slots['kibo-picker'] ? 'button' : undefined"
                :disabled="$slots['kibo-picker'] && !lane.actorId || undefined"
                :data-cn-tooltip="$slots['kibo-picker'] && lane.actorId ? '奇波配置' : undefined"
                :data-testid="$slots['kibo-picker'] ? 'workbench-direct-kibo-picker' : undefined"
                @click="$slots['kibo-picker'] && openLaneLoadoutPicker(lane, 'kibo')">
                <strong>{{ compactPlanning && lane.identity?.kiboId ? lane.detail : '奇波' }}</strong>
                <small v-if="!compactPlanning || !lane.identity?.kiboId">{{ compactPlanning ? (lane.actorId ? '选择奇波' : '先选角色') : lane.detail }}</small>
              </component>
            </component>
            <button v-if="compactPlanning && lane.identity?.kiboId && cnLaneHeaderFor(lane)?.petEnergy"
              type="button" class="cn-pet-energy-pill" data-testid="cn-pet-initial-energy"
              :disabled="cnEnergyDisabled" aria-haspopup="dialog"
              :data-cn-tooltip="cnEnergyDisabled ? '实录锁定 · 奇波初始能量' : '调整奇波初始能量'"
              :aria-label="`${lane.identity.kiboName} 初始能量 ${petEnergyText(cnLaneHeaderFor(lane).petEnergy)}`"
              @click.stop="openPetEnergy(lane, $event.currentTarget)">
              <span aria-hidden="true">⚡</span> {{ petEnergyText(cnLaneHeaderFor(lane).petEnergy) }}
            </button>
          </template>
          <template v-else-if="lane.curve">
            <i class="lane-curve-mark" aria-hidden="true" />
            <span class="lane-subtrack-copy">
              <strong>{{ lane.name }}</strong>
              <TimelineInitialEnergyInput
                v-if="isTimelineInitialEnergyEditable(lane)"
                :label="
                  lane.kind === 'actor-special-resource-curve'
                    ? '初始值'
                    : lane.detail
                "
                :value="lane.curve.initialValue"
                :max-value="lane.curve.maxValue"
                :step-value="lane.curve.inputStep"
                :owner-kind="
                  lane.kind === 'kibo-energy-curve'
                    ? 'kibo'
                    : lane.kind === 'actor-special-resource-curve'
                      ? 'special-resource'
                      : 'actor'
                "
                :actor-id="lane.actorId"
                :character-id="lane.identity?.characterId"
                :slot-id="lane.identity?.slotId"
                :kibo-id="lane.identity?.kiboId"
                :resource-identity="lane.identity?.resourceIdentity"
                @commit="commitTimelineInitialEnergy(lane, $event)"
              />
              <small v-else>
                {{ lane.detail }} ·
                {{ formatTopologyCurveLaneValue(lane) }}
              </small>
            </span>
          </template>
          <template v-else-if="lane.kind === 'tuning-mark-empty'">
            <i class="lane-curve-mark" aria-hidden="true" />
            <span class="lane-subtrack-copy">
              <strong>队伍印记</strong>
              <small>暂无已验证印记变化</small>
            </span>
          </template>
          <template v-else>
            <span>{{ lane.name }}</span>
            <small>{{ lane.detail }}</small>
          </template>
        </div>
        <div
          v-if="!exportMode && !compactPlanning"
          class="timeline-scrollbar-clearance label-clearance"
          aria-hidden="true"
          data-testid="workbench-timeline-label-scrollbar-clearance"
        />
      </div>

      <div
        ref="timelineViewportRef"
        class="timeline-viewport"
        data-testid="workbench-timeline-viewport"
        @scroll="synchronizeTimelineScroll('timeline')"
        @wheel="handleTimelineWheel"
      >
        <div
          ref="laneRef"
          class="timeline-lane timeline-canvas"
          :style="timelineTrackStyle"
          :class="{ 'box-selection-active': boxSelectionMode }"
          data-testid="workbench-timeline-lane"
          @pointerdown="beginBoxSelection"
          @click="selectTimelineFrameFromPointer"
          @contextmenu.prevent="openTimelineContextMenu"
        >
          <div v-for="pause in timeStopCurtains" :key="pause.clockStartMs" class="cn-timestop-curtain"
            :class="{
              'is-live-estimated': pause.livePreviewState === 'estimated',
              'is-live-uncertain': pause.livePreviewState === 'uncertain',
            }"
            :style="pause.style" :data-start-ms="pause.startMs" :data-end-ms="pause.endMs"
            :data-live-preview-state="pause.livePreviewState || undefined"
            data-testid="cn-timestop-curtain" aria-hidden="true" />
          <div
            v-if="actionPlacementPreview?.active"
            class="action-placement-guide requested"
            :class="placementPreviewStatusClass"
            :style="
              actionPlacementGuideStyle(
                actionPlacementPreview.proposal?.requestedStartMs
              )
            "
            data-testid="workbench-action-placement-request-guide"
          >
            <span>{{ placementPreviewRequestedFrameLabel }}</span>
          </div>
          <div
            v-if="showSuggestedPlacementGuide"
            class="action-placement-guide suggested"
            :class="placementPreviewStatusClass"
            :style="
              actionPlacementGuideStyle(
                actionPlacementPreview.proposal?.suggestedStartMs
              )
            "
            data-testid="workbench-action-placement-suggested-guide"
          >
            <span>{{ placementPreviewSuggestedFrameLabel }}</span>
          </div>
          <div
            v-if="selectedCycleSection"
            class="cycle-section-highlight"
            :style="cycleSectionHighlightStyle"
            :data-section-id="selectedCycleSection.sectionId"
            data-testid="workbench-cycle-section-highlight"
          />
          <button
            v-for="boundary in cycleBoundaries"
            :key="boundary.id"
            class="cycle-boundary"
            :class="{ selected: boundary.id === selectedCycleBoundaryId }"
            :style="cycleBoundaryStyle(boundary)"
            type="button"
            :data-boundary-id="boundary.id"
            :data-time-ms="cycleBoundaryTimeMs(boundary)"
            data-testid="workbench-cycle-boundary"
            :data-cn-tooltip="`循环边界 ${formatFrameTime(cycleBoundaryTimeMs(boundary))}`"
            @pointerdown.stop="beginCycleBoundaryDrag($event, boundary)"
            @contextmenu.prevent.stop="
              openCycleBoundaryContextMenu($event, boundary)
            "
          >
            <span>{{ formatFrameTime(cycleBoundaryTimeMs(boundary)) }}</span>
          </button>
          <svg
            v-if="actionRelationGeometry.length"
            class="action-relation-layer"
            :viewBox="actionRelationViewBox"
            preserveAspectRatio="none"
            data-testid="workbench-action-relation-layer"
          >
            <g
              v-for="relation in actionRelationGeometry"
              :key="relation.id"
              class="action-relation"
              :class="[
                `kind-${relation.kind}`,
                `status-${relation.status}`,
                { selected: isRelationSelected(relation) },
              ]"
            >
              <path
                class="action-relation-path"
                :d="relation.path"
                vector-effect="non-scaling-stroke"
              />
              <circle
                class="action-relation-endpoint"
                :cx="relation.targetX"
                :cy="relation.targetY"
                r="0.7"
                vector-effect="non-scaling-stroke"
              />
              <path
                class="action-relation-hit"
                :d="relation.path"
                vector-effect="non-scaling-stroke"
                :data-relation-id="relation.id"
                :data-relation-kind="relation.kind"
                data-testid="workbench-action-relation"
                @pointerdown.stop
                @click.stop="selectTimelineRelation(relation)"
                @contextmenu.prevent.stop="
                  openTimelineRelationContextMenu($event, relation)
                "
              >
                <title>{{ relation.title }}</title>
              </path>
            </g>
          </svg>
          <div
            v-if="boxSelectionState"
            class="box-selection-overlay"
            :style="boxSelectionStyle"
            data-testid="workbench-timeline-box-selection"
          ></div>
          <div
            class="timeline-frame-cursor"
            :style="timelineCursorStyle"
            :data-frame-index="timelineCursor.frameIndex"
            :data-time-ms="timelineCursor.timeMs"
            data-testid="workbench-timeline-frame-cursor"
          >
            <span
              v-if="compactPlanning"
              class="timeline-frame-cursor-stem"
              data-testid="workbench-timeline-frame-cursor-stem"
              aria-hidden="true"
            />
            <div
              class="timeline-frame-cursor-handle"
              data-testid="workbench-timeline-frame-cursor-handle"
              role="slider"
              tabindex="0"
              :aria-valuemin="0"
              :aria-valuemax="timelineCursor.maxFrameIndex"
              :aria-valuenow="timelineCursor.frameIndex"
              aria-label="时间轴帧游标"
              @pointerdown.stop="beginTimelineCursorDrag"
              @click.stop
              @keydown.left.prevent="nudgeTimelineCursor($event, -1)"
              @keydown.right.prevent="nudgeTimelineCursor($event, 1)"
            />
          </div>
          <div
            v-if="cnLibraryDrag?.targetLaneId"
            class="cn-library-align-line"
            :class="[
              { 'label-before': cnDropTimeNearRight },
              cnLibraryDrag.handoffSnap ? `is-snap-${cnLibraryDrag.handoffSnap.kind}` : '',
            ]"
            data-testid="cn-library-align-line"
            :data-start-ms="cnLibraryDrag.startMs"
            :data-handoff-snap="cnLibraryDrag.handoffSnap?.kind || ''"
            :style="{ left: `${clampPercent(cnLibraryDrag.startMs / durationMs * 100)}%` }"
            aria-hidden="true"
          >
            <span class="cn-library-align-pill" :style="cnLibraryAlignPillStyle">
              {{ cnLibraryDrag.handoffSnap ? formatCnHandoffSnapBanner(cnLibraryDrag.handoffSnap) : `${(cnLibraryDrag.startMs / 1000).toFixed(2)}s` }}
            </span>
          </div>
          <div
            v-if="cnActionDragAlign"
            class="cn-library-align-line cn-action-drag-align-line"
            :class="[
              { 'label-before': cnActionDragAlign.nearRight },
              cnActionDragAlign.snapped ? `is-snap-${cnActionDragAlign.snapped.kind}` : '',
            ]"
            data-testid="cn-action-drag-align-line"
            :data-start-ms="cnActionDragAlign.startMs"
            :data-handoff-snap="cnActionDragAlign.snapped?.kind || ''"
            :style="{ left: `${clampPercent(cnActionDragAlign.startMs / durationMs * 100)}%` }"
            aria-hidden="true"
          >
            <span class="cn-library-align-pill" :style="cnActionDragAlignPillStyle">
              {{ cnActionDragAlign.pillText }}
            </span>
          </div>
          <div
            v-if="cnKillMarker"
            class="cn-kill-time-line"
            :class="{
              'label-before': cnKillMarker.badgeSide === 'left',
              'badge-dropped': cnKillMarker.badgeDropRow,
              'is-badge-hidden': Boolean(activeCnHandoffOverlay && activeCnHandoffOverlay.laneId === timelineLanes[0]?.id),
            }"
            data-testid="cn-timeline-kill-line"
            :data-elapsed-ms="cnKillMarker.elapsedMs"
            :data-campaign-ms="cnKillMarker.campaignMs ?? ''"
            :data-badge-side="cnKillMarker.badgeSide"
            :data-badge-avoided="cnKillMarker.badgeAvoided"
            :style="{ left: `${cnKillMarker.leftPercent}%` }"
            :data-cn-tooltip="cnKillMarker.title || undefined"
            aria-hidden="true"
          >
            <span
              class="cn-kill-time-stem"
              data-testid="cn-timeline-kill-stem"
              aria-hidden="true"
            />
            <span
              class="cn-kill-time-badge"
              data-testid="cn-timeline-kill-badge"
              :data-badge-side="cnKillMarker.badgeSide"
              :data-badge-avoided="cnKillMarker.badgeAvoided"
              :data-cn-tooltip="cnKillMarker.title || undefined"
            >
              {{ cnKillMarker.badgeText }}
            </span>
          </div>
          <div
            v-for="lane in timelineLanes"
            :key="lane.id"
            class="lane-row"
            :class="{
              'cn-drop-eligible': cnDropLaneIds.has(lane.id),
              'cn-drop-rejected': lane.id === cnWrongDropLaneId,
              'is-empty-kibo': compactPlanning && isEmptyCompactKiboLane(lane),
              'is-reorder-dragging': isCnReorderDraggingLane(lane),
              'is-reorder-drop-before': isCnReorderDropBeforeLane(lane),
              'is-reorder-drop-after': isCnReorderDropAfterLane(lane),
              'drop-target':
                (lane.id === dragTargetLaneId &&
                  lane.id !== dragInitialLaneId) ||
                lane.id === externalDropTargetLaneId ||
                lane.id === externalTimelineEntryDrag?.targetLaneId,
            }"
            :data-lane-id="lane.id"
            :data-lane-kind="lane.kind"
            :data-empty-kibo="compactPlanning && isEmptyCompactKiboLane(lane) ? 'true' : undefined"
            :data-reorder-dragging="isCnReorderDraggingLane(lane) ? 'true' : undefined"
            :data-reorder-drop="isCnReorderDropBeforeLane(lane) ? 'before' : (isCnReorderDropAfterLane(lane) ? 'after' : undefined)"
            :data-actor-id="lane.actorId || ''"
            :data-team-slot-id="lane.identity?.slotId || ''"
            :data-editable="lane.editable ? 'true' : 'false'"
            :data-library-drop-target="
              lane.id === externalTimelineEntryDrag?.targetLaneId
                ? 'true'
                : 'false'
            "
            data-testid="workbench-timeline-row"
            :style="laneRowStyle(lane)"
            :ref="element => setLaneRowRef(element, lane.id)"
            @dragenter="handleTimelineEntryDragOver($event, lane)"
            @dragover="handleTimelineEntryDragOver($event, lane)"
            @dragleave="handleTimelineEntryDragLeave($event, lane)"
            @drop="handleTimelineEntryDrop($event, lane)"
          >
            <div
              v-if="activeCnHandoffOverlay && activeCnHandoffOverlay.laneId === lane.id && activeCnHandoffOverlay.ruler.markers.length"
              class="cn-handoff-ruler"
              data-testid="cn-handoff-ruler"
              :data-handoff-status="activeCnHandoffOverlay.ruler.status"
              :data-alt-disabled="activeCnHandoffOverlay.altDisabled ? 'true' : 'false'"
              aria-hidden="true"
            >
              <div
                v-for="(marker, markerIndex) in activeCnHandoffOverlay.ruler.markers"
                :key="`${marker.inputAtMs}-${marker.labels.join('-')}`"
                class="cn-handoff-marker"
                :class="[
                  `is-kind-${cnHandoffMarkerPrimaryKind(marker)}`,
                  {
                    'is-merged': marker.points.length > 1,
                    'is-snapped': isCnHandoffMarkerSnapped(marker),
                    'is-unverified': !marker.points.some(point => point.snapEligible),
                    'is-near-left': Boolean(activeCnHandoffOverlay.markerLayouts[markerIndex]?.nearLeft),
                    'is-near-right': durationMs > 0 && marker.inputAtMs / durationMs > 0.78,
                  },
                ]"
                data-testid="cn-handoff-marker"
                :data-handoff-kind="cnHandoffMarkerPrimaryKind(marker)"
                :data-handoff-kinds="marker.points.map(point => point.kind).join(',')"
                :data-handoff-glyphs="cnHandoffMarkerKinds(marker).join(',')"
                :data-input-ms="marker.inputAtMs"
                :data-merged-count="marker.points.length"
                :data-delta-ms="marker.points.map(point => point.deltaMs).join(',')"
                :data-snapped="isCnHandoffMarkerSnapped(marker) ? 'true' : 'false'"
                :data-snap-eligible="marker.points.some(point => point.snapEligible) ? 'true' : 'false'"
                :data-handoff-verified="marker.points.some(point => point.snapEligible) ? 'true' : 'false'"
                :data-glyph-row="activeCnHandoffOverlay.markerLayouts[markerIndex]?.glyphRow ?? 0"
                :data-label-row="activeCnHandoffOverlay.markerLayouts[markerIndex]?.row ?? 0"
                :data-cn-tooltip="formatCnHandoffMarkerTooltip(marker, activeCnHandoffOverlay.guide) || undefined"
                :style="{ left: `${clampPercent(durationMs > 0 ? (marker.inputAtMs / durationMs) * 100 : 0)}%` }"
              >
                <span
                  class="cn-handoff-stem"
                  data-handoff-layer="stem"
                  :style="activeCnHandoffOverlay.markerLayouts[markerIndex]?.stemStyle"
                />
                <span
                  class="cn-handoff-glyph"
                  :class="{ 'is-multi-glyph': cnHandoffMarkerKinds(marker).length > 1 }"
                  data-handoff-layer="glyph"
                  :data-glyph-row="activeCnHandoffOverlay.markerLayouts[markerIndex]?.glyphRow ?? 0"
                  :style="activeCnHandoffOverlay.markerLayouts[markerIndex]?.glyphStyle"
                >
                  <template v-for="glyphKind in cnHandoffMarkerKinds(marker)" :key="glyphKind">
                    <svg
                      v-if="glyphKind === 'safe'"
                      class="cn-handoff-glyph-icon is-glyph-safe"
                      data-handoff-glyph-kind="safe"
                      viewBox="0 0 10 10"
                      width="9"
                      height="9"
                    >
                      <polygon points="5,0.6 9.4,5 5,9.4 0.6,5" fill="currentColor" />
                    </svg>
                    <svg
                      v-else-if="glyphKind === 'effectSafe'"
                      class="cn-handoff-glyph-icon is-glyph-effectSafe"
                      data-handoff-glyph-kind="effectSafe"
                      viewBox="0 0 10 10"
                      width="9"
                      height="9"
                    >
                      <polygon points="5,0.4 6.5,3.5 9.6,5 6.5,6.5 5,9.6 3.5,6.5 0.4,5 3.5,3.5" fill="currentColor" />
                    </svg>
                    <svg
                      v-else-if="glyphKind === 'cooldownReady'"
                      class="cn-handoff-glyph-icon is-glyph-cooldownReady"
                      data-handoff-glyph-kind="cooldownReady"
                      viewBox="0 0 10 10"
                      width="9"
                      height="9"
                    >
                      <circle cx="5" cy="5" r="3.8" fill="none" stroke="currentColor" stroke-width="1.5" />
                      <path d="M5 2.7V5.2L6.8 6.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    <svg
                      v-else-if="glyphKind === 'switchHandoff'"
                      class="cn-handoff-glyph-icon is-glyph-switchHandoff"
                      data-handoff-glyph-kind="switchHandoff"
                      viewBox="0 0 10 10"
                      width="9"
                      height="9"
                    >
                      <path d="M1.4 3.4H8.4M6.3 1.5L8.4 3.4L6.3 5.3M8.6 6.6H1.6M3.7 4.7L1.6 6.6L3.7 8.5" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    <svg
                      v-else-if="glyphKind === 'earliest'"
                      class="cn-handoff-glyph-icon is-glyph-earliest"
                      data-handoff-glyph-kind="earliest"
                      viewBox="0 0 10 10"
                      width="9"
                      height="9"
                    >
                      <polygon points="1,1.6 9,1.6 5,8.6" fill="var(--surface, #f7f4ec)" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
                    </svg>
                    <svg
                      v-else
                      class="cn-handoff-glyph-icon is-glyph-sustained"
                      data-handoff-glyph-kind="sustained"
                      viewBox="0 0 10 10"
                      width="9"
                      height="9"
                    >
                      <line x1="3" y1="1.5" x2="3" y2="8.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                      <line x1="7" y1="1.5" x2="7" y2="8.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                    </svg>
                  </template>
                </span>
                <span
                  v-if="!activeCnHandoffOverlay.markerLayouts[markerIndex]?.hideTag"
                  class="cn-handoff-tag"
                  data-testid="cn-handoff-marker-label"
                  data-handoff-layer="tag"
                  :data-label-row="activeCnHandoffOverlay.markerLayouts[markerIndex]?.row ?? 0"
                  :style="activeCnHandoffOverlay.markerLayouts[markerIndex]?.tagStyle"
                >
                  {{ activeCnHandoffOverlay.markerLayouts[markerIndex]?.label ?? formatCnHandoffMarkerSummary(marker) }}
                </span>
              </div>
            </div>
            <div
              v-if="cnActionDragOrigin && cnActionDragOrigin.laneId === lane.id"
              class="cn-action-drag-origin"
              data-testid="cn-action-drag-origin"
              :style="cnActionDragOrigin.style"
              aria-hidden="true"
            />
            <div v-if="!compactPlanning && lane.id === cnLibraryDrag?.targetLaneId" class="cn-drop-time"
              :class="{ 'label-before': cnDropTimeNearRight }"
              data-testid="cn-library-drop-time" :data-start-ms="cnLibraryDrag.startMs"
              :style="{ left: `${clampPercent(cnLibraryDrag.startMs / durationMs * 100)}%` }">
              <span>{{ cnLibraryDrag.handoffSnap ? formatCnHandoffSnapBanner(cnLibraryDrag.handoffSnap) : `${(cnLibraryDrag.startMs / 1000).toFixed(2)}s` }}</span>
            </div>
            <div
              v-if="lane.id === cnLibraryDrag?.targetLaneId"
              class="cn-library-instant-ghost"
              :class="{ 'is-switch': cnLibraryDrag.entry?.type === 'switch' }"
              data-testid="cn-library-instant-ghost"
              :data-start-ms="cnLibraryDrag.startMs"
              :data-duration-ms="cnLibraryDrag.estimatedDurationMs || 1200"
              :data-form-variant="cnLibraryDrag.display?.variantKey || undefined"
              :style="cnLibraryInstantGhostStyle(lane)"
              aria-hidden="true"
            >
              <span
                v-if="cnLibraryDrag.display?.badge"
                class="cn-action-form-badge"
                :class="cnLibraryDrag.display.variantKey === 'special-heavy' ? 'is-outlined' : 'is-solid'"
                data-testid="cn-library-instant-ghost-form-badge"
                aria-hidden="true"
              >{{ cnLibraryDrag.display.badge }}</span>
              <strong class="cn-instant-ghost-name">{{ cnLibraryDrag.label || cnLibraryDrag.entry?.label }}</strong>
              <span v-if="cnLibraryDrag.estimatedDurationMs" class="cn-instant-ghost-dur">
                {{ (cnLibraryDrag.estimatedDurationMs / 1000).toFixed(2) }}s
              </span>
            </div>
            <template v-if="compactPlanning && !cnLibraryDrag && !dragState?.moved && !planningPreview?.active">
              <button v-for="[start, group] in planningConflictMarkers.get(lane.id)" :key="`conflict-${start}`"
                type="button" class="cn-conflict-marker" data-testid="cn-conflict-marker"
                :class="{ 'marker-before': start > durationMs * 0.98 }" :data-start-ms="start"
                :style="{ left: timeToTimelinePercent(start) + '%', top: Math.max(0, getTimelineActionTop(lane, 0) - 20) + 'px' }"
                :aria-pressed="group.some(action => action.id === selectedActionId)"
                :aria-label="conflictMarkerTitle(start, group)" :data-cn-tooltip="conflictMarkerTitle(start, group) || undefined"
                @pointerdown.stop @click.stop="selectConflictMarker($event, group)">
                <span aria-hidden="true">!{{ group.length > 1 ? group.length : '' }}</span>
              </button>
            </template>
            <div v-for="marker in planningMode?planningSwitchMarkers.filter(m=>m.actorId===lane.actorId):[]" :key="`cn-switch-${marker.id}`"
              class="cn-switch-marker" data-testid="cn-switch-exit-marker" :data-time-ms="marker.timeMs" :data-cn-tooltip="`${marker.label} · ${marker.timeMs}ms · 待核心验证`"
              :style="{left:`${clampPercent(marker.timeMs/durationMs*100)}%`}"><span>{{ marker.label }}</span></div>
            <div
              v-for="ghost in placementGhostsForLane(lane)"
              :key="ghost.id"
              class="action-placement-ghost"
              :class="placementPreviewStatusClass"
              :style="actionPlacementGhostStyle(ghost, lane)"
              :data-action-id="ghost.id"
              :data-lane-id="lane.id"
              :data-placement-status="
                actionPlacementPreview.proposal?.status ?? ''
              "
              :data-requested-start-ms="
                actionPlacementPreview.proposal?.requestedStartMs ?? ''
              "
              :data-suggested-start-ms="
                actionPlacementPreview.proposal?.suggestedStartMs ?? ''
              "
              data-testid="workbench-action-placement-ghost"
              :data-cn-tooltip="formatActionPlacementPreviewTitle(ghost) || undefined"
            >
              <img
                v-if="resolveWorkbenchActionVisualIdentity(ghost).iconUrl"
                :src="resolveWorkbenchActionVisualIdentity(ghost).iconUrl"
                alt=""
                aria-hidden="true"
              />
              <strong>{{ ghost.label }}</strong>
              <small>{{ msToFrame(ghost.startMs) }}F</small>
            </div>
            <div
              v-for="interval in controlledIntervalsForLane(lane)"
              :key="interval.intervalId"
              class="controlled-actor-interval"
              :style="controlledActorIntervalStyle(interval, lane)"
              :data-interval-id="interval.intervalId"
              :data-actor-id="interval.actorId"
              :data-start-frame-index="interval.startFrameIndex"
              :data-end-frame-index="interval.endFrameIndex"
              data-testid="workbench-controlled-actor-interval"
            />
            <div
              v-if="lane.curve"
              class="timeline-state-curve"
              :class="`curve-${lane.curve.trackKey}`"
              :style="timelineCurveStyle(lane)"
              :data-track-key="lane.curve.trackKey"
              :data-actor-id="lane.curve.actorId || ''"
              :data-initial-value="lane.curve.initialValue"
              :data-current-value="lane.curve.currentValue"
              :data-cursor-value="lane.curve.cursorValue"
              :data-cursor-frame-index="timelineCursor.frameIndex"
              :data-max-value="lane.curve.maxValue ?? ''"
              :data-point-count="lane.curve.pointCount"
              :data-simulation-point-count="lane.curve.simulationPointCount"
              :data-semantic-node-count="lane.curve.semanticNodes.length"
              data-testid="workbench-timeline-state-curve"
            >
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <polyline
                  :points="lane.curve.stepPoints"
                  :data-lane-id="lane.id"
                  :data-track-key="lane.curve.trackKey"
                  :data-point-count="lane.curve.displayPointCount"
                  data-testid="workbench-timeline-state-curve-line"
                />
                <circle
                  class="timeline-state-curve-cursor"
                  :cx="timelineCursor.xPercent"
                  :cy="lane.curve.cursorYPercent"
                  r="2.2"
                  :data-current-value="lane.curve.cursorValue"
                  :data-frame-index="timelineCursor.frameIndex"
                  data-testid="workbench-timeline-state-curve-cursor"
                />
              </svg>
              <button
                v-for="point in lane.curve.semanticNodes"
                :key="point.id"
                class="timeline-state-curve-node"
                :class="{
                  selected: isTimelineCurveNodeSelected(lane, point),
                  'cn-review-interaction': planningReview,
                }"
                type="button"
                :style="runtimeCurveNodeStyle(point)"
                :data-cn-tooltip="formatTimelineCurveNodeTitle(lane, point) || undefined"
                :aria-label="formatTimelineCurveNodeTitle(lane, point)"
                :data-action-id="point.actionId"
                :data-hit-key="point.hitKey"
                :data-mark-id="lane.curve.markId || ''"
                :data-event-kinds="point.eventKinds?.join(',') || ''"
                :data-state-point-id="point.statePointId"
                :data-state-point-ids="point.statePointIds.join(',')"
                :data-runtime-focus-source="
                  point.statePointIds.includes(flowSelectedStateCurvePointId)
                    ? flowRuntimeFocusSource
                    : ''
                "
                :data-event-count="point.eventCount"
                :data-time-ms="point.timeMs"
                :data-frame-index="point.frameIndex"
                :data-current-value="point.currentValue"
                data-testid="workbench-timeline-state-curve-node"
                @pointerdown.stop
                @click.stop="selectTimelineCurveNode(lane, point)"
              />
            </div>
            <CnTimelineBuffBand
              v-if="compactPlanning && cnOverlayLayers?.buffs && cnTimelineOverlays && (lane.kind === 'actor-action' || (lane.kind === 'actor-kibo' && !isEmptyCompactKiboLane(lane)))"
              :bars="cnBuffBarsForLane(lane)"
              :duration-ms="durationMs"
              :compact="cnTrackDensity === 'compact'"
              :max-rows="lane.kind === 'actor-action' ? 2 : 1"
              :slot-color-var="cnLaneColorVar(lane)"
              :selected-id="cnFocusItem?.kind === 'buff' ? cnFocusItem.id : ''"
              :track-width-px="timelineTrackWidthPx"
              :playhead-ms="timelineCursor.timeMs"
              :kill-elapsed-ms="cnKillMarker?.elapsedMs ?? null"
              :avoid-ranges-px="cnStanceAvoidRangesForLane(lane)"
              @select-buff="handleSelectCnBuff($event)"
            />
            <CnTimelineCooldownRail
              v-if="compactPlanning && cnOverlayLayers?.cooldowns && cnTimelineOverlays && (lane.kind === 'actor-action' || (lane.kind === 'actor-kibo' && !isEmptyCompactKiboLane(lane)))"
              :bars="cnCooldownBarsForLane(lane)"
              :duration-ms="durationMs"
              :compact="cnTrackDensity === 'compact'"
              :is-kibo="lane.kind === 'actor-kibo'"
              :slot-color-var="cnLaneColorVar(lane)"
              :selected-id="cnFocusItem?.kind === 'cd' ? cnFocusItem.id : ''"
              :track-width-px="timelineTrackWidthPx"
              @select-cooldown="handleSelectCnCooldown($event)"
            />
            <button
              v-for="(hit, hitIndex) in (compactPlanning && !cnOverlayLayers?.hits) ? [] : lane.reviewHits"
              :key="`${hit.timeMs}-${hit.primaryHitKey ?? hit.ids[0] ?? ''}`"
              type="button"
              class="cn-review-hit cn-review-interaction"
              :class="{
                selected:
                  hit.ids.some(id => selectedReviewIds.includes(id)) ||
                  (hit.reviewIds ?? []).some(id => selectedReviewIds.includes(id)) ||
                  (cnFocusItem?.kind === 'hit' && (hit.primaryHitKey === cnFocusItem.id || hit.ids.includes(cnFocusItem.id))),
                'cn-review-recorded-event': hit.recordedEvent,
                'cn-hit-diamond': compactPlanning,
                'is-kibo': lane.kind === 'actor-kibo',
                'is-coop': Boolean(hit.hitLabel),
              }"
              :style="{ left: clampPercent(hit.timeMs / durationMs * 100) + '%', top: (compactPlanning ? cnHitTopPx(lane) : getTimelineActionAreaBottom(lane) + 3) + 'px' }"
              :data-cn-tooltip="reviewHitTitle(hit) || undefined"
              :aria-label="reviewHitTitle(hit)"
              :data-time-ms="hit.timeMs"
              :data-hit-count="hit.hitCount ?? hit.ids.length"
              :data-hit-key="hit.primaryHitKey ?? hit.ids[0] ?? ''"
              :data-hit-label="hit.hitLabel || undefined"
              :data-damage="hit.totalDamage ?? ''"
              :data-hit-index="hitIndex"
              data-testid="cn-timeline-review-hit"
              @pointerdown.stop="onCnHitPointerDown($event)"
              @click.stop="handleSelectCnHit(hit, lane, $event)"
            >
              <span v-if="!compactPlanning && hit.ids.length > 1">{{ hit.ids.length }}</span>
            </button>
            <button
              v-for="window in lane.cooldownWindows"
              :key="window.windowId"
              class="cooldown-window"
              :class="{ 'cn-review-interaction': window.reviewId, 'cn-review-selected': selectedReviewIds.includes(window.reviewId) }"
              type="button"
              :style="cooldownWindowStyle(window, lane)"
              :data-cn-tooltip="formatCooldownWindowTitle(window) || undefined"
              :aria-label="formatCooldownWindowTitle(window)"
              :data-action-id="window.actionId"
              :data-skill-id="window.skillId || ''"
              :data-charge-index="window.chargeIndex"
              :data-start-ms="window.startMs"
              :data-end-ms="window.endMs"
              :data-base-duration-ms="
                window.baseDurationMs || window.durationMs
              "
              :data-effective-duration-ms="
                window.effectiveDurationMs || window.durationMs
              "
              :data-modifier-count="window.modifierCount || 0"
              :data-cooldown-evaluation-status="
                window.cooldownEvaluation?.status || ''
              "
              :data-start-frame-index="msToFrame(window.startMs)"
              :data-end-frame-index="msToFrame(window.endMs)"
              :data-confidence="window.confidence || ''"
              :data-tracking-status="window.trackingStatus || ''"
              :data-owner-kind="window.ownerKind || 'actor'"
              :data-owner-id="window.ownerId || window.actorId || ''"
              :data-cooldown-slot="window.cooldownSlot ?? 0"
              :data-window-id="window.windowId"
              :data-review-id="window.reviewId"
              data-testid="workbench-timeline-cooldown-window"
              @pointerdown.stop
              @click.stop="selectCooldownWindow(window)"
            >
              <span class="cooldown-window-glyph" aria-hidden="true">CD</span>
              <span class="cooldown-window-label">{{ window.actionName }}</span>
              <small>{{ formatCooldownWindowStatus(window) }}</small>
            </button>

            <TimelineSwitchEventMarker
              v-for="action in timelineSwitchEvents(lane)"
              :key="action.id"
              :action="action"
              :actors="actors"
              :lane-id="lane.id"
              :frame-index="msToFrame(action.startMs + switchPreviewOffsetMs(action))"
              :timeline-duration-ms="durationMs"
              :top-px="Math.max(0, getTimelineActionTop(lane, 0) - 38)"
              :preview-offset-ms="switchPreviewOffsetMs(action)"
              :selected="action.id === flowSelectedActionId"
              :multi-selected="selectedActionIdSet.has(action.id)"
              :dragging="isDraggingAction(action.id)"
              :cursor-active="isActionActiveAtTimelineCursor(action)"
              :readiness="getActionReadiness(action)"
              @click.stop="handleActionClick($event, action)"
              @contextmenu.prevent.stop="openActionContextMenu($event, action)"
              @keydown.enter.prevent="handleActionSelect($event, action)"
              @keydown.space.prevent="handleActionSelect($event, action)"
              @keydown.left.prevent="nudgeAction($event, action, -1)"
              @keydown.right.prevent="nudgeAction($event, action, 1)"
              @keydown.delete.prevent="deleteActionSelection(action)"
              @keydown.backspace.prevent="deleteActionSelection(action)"
              @pointerdown.stop="beginDrag($event, action)"
            />

            <div
              v-for="action in timelineBlockActions(lane)"
              :key="action.id"
              class="action-block"
              :class="[
                {
                  selected: planningEditActionId(action) === flowSelectedActionId,
                  'multi-selected': selectedActionIdSet.has(planningEditActionId(action)),
                  dragging: isDraggingAction(planningEditActionId(action)),
                  'primary-dragging': Boolean(dragState?.moved) && dragState?.actionId === planningEditActionId(action),
                  overlap: overlapActionIds.has(action.id),
                  resizing: action.id === resizingActionId,
                  'auto-delayed': action.insertion?.autoDelayed,
                  'batch-selected': isActionInSelectedBatch(action),
                  'edit-focused': isActionEditFocused(action),
                  'has-result-edit': isTimelineActionResultEditVisible(action),
                  'cursor-active': isActionActiveAtTimelineCursor(action),
                  'readiness-blocked':
                    getActionReadiness(action).status === 'blocked',
                  'readiness-unresolved':
                    getActionReadiness(action).status ===
                    'ready-with-unresolved-conditions',
                  'derived-readonly': isSwitchTriggeredDerivedAction(action)||(action.sourceTriggeredFragment&&!action.pairedJointAttack),
                  'cn-source-action': planningMode,
                  'cn-timing-pending': isCnActionTimingPending(action),
                  'cn-preview-changed': planningMode && isPlanningPreviewChanged(action),
                  'cn-preview-conflict': planningMode && (action.timingWarning || planningConflictIds.has(planningEditActionId(action))),
                  'cn-diag-rejected': Boolean(planningMode && resolveCnActionDiagnostic(action)?.severity === 'rejected'),
                  'cn-diag-uncertain': Boolean(planningMode && resolveCnActionDiagnostic(action)?.severity === 'uncertain'),
                  'has-cn-diagnostic-badge': Boolean(planningMode && resolveCnActionDiagnostic(action)),
                  'cn-damage-interrupted': planningMode && !resolveCnActionDiagnostic(action) && action.timing?.status==='computed' && !action.displayTimingPending && action.completion?.status==='damage-interrupted',
                  'cn-preview-insert': planningMode && planningPreview?.kind==='insert' && !actionsById.has(action.id),
                  'cn-unnamed-skill': Boolean(action.skillLabel && !action.skillLabel.named),
                  'cn-ultimate-action': action.actionKind === 'ultimate',
                  'has-cn-form-variant': Boolean(
                    planningMode &&
                    action.display?.variantKey &&
                    action.display.variantKey !== 'normal' &&
                    action.display.variantKey !== 'heavy' &&
                    action.display.variantKey !== 'heavy-thrust'
                  ),
                  'has-cn-damage-warning': Boolean(planningMode && action.timing?.status === 'computed' && !action.displayTimingPending && action.completion?.status === 'damage-interrupted'),
                  'is-cn-ultra-narrow': Boolean(planningMode && resolveCnActionRenderedWidthPx(action) < 8),
                  'is-cn-min-width': Boolean(
                    compactPlanning &&
                    resolveTimelineActionDisplayDurationMs(action) > 0 &&
                    resolveCnActionRenderedWidthPx(action) < CN_COMPACT_ACTION_MIN_WIDTH_PX
                  ),
                  'is-cn-end-clamped': Boolean(
                    compactPlanning &&
                    resolveTimelineActionDisplayDurationMs(action) > 0 &&
                    isCnCompactActionEndClamped(
                      clampPercent(
                        ((action.startMs + (!planningMode && isDraggingAction(action.id) ? (dragState?.currentOffsetMs ?? 0) : 0)) /
                          Math.max(1, durationMs || 1)) * 100
                      )
                    )
                  ),
                  'is-cn-crowded-left': Boolean(compactPlanning && cnCrowdedLeftActionIds.has(action.id)),
                },
                `type-${action.type}`,
              ]"
              :style="actionStyle(action, lane)"
              :data-action-id="action.id"
              :data-form-variant="planningMode ? (action.display?.variantKey ?? '') : ''"
              :data-form-badge="planningMode ? (resolveCnActionFormPresentation(action)?.badgeText ?? '') : ''"
              :data-source-triggered-fragment="action.sourceTriggeredFragment ? 'true' : 'false'"
              :data-source-input-action-id="action.sourceInputActionId ?? ''"
              :data-action-type="action.type"
              :data-skill-id="action.skillId ?? ''"
              :data-start-ms="action.startMs"
              :data-duration-ms="action.durationMs"
              :data-display-duration-ms="action.displayDurationMs ?? action.durationMs"
              :data-optimal-cutoff-ms="action.optimalDisplayCutoffMs ?? ''"
              :data-display-timing-pending="action.displayTimingPending ? 'true' : 'false'"
              :data-action-outcome="planningMode ? action.completion?.status ?? 'unknown' : ''"
              :data-timing-status="action.timing?.status ?? ''"
              :data-preview-changed="isPlanningPreviewChanged(action) ? 'true' : 'false'"
              :data-preview-conflict="(action.timingWarning || planningConflictIds.has(planningEditActionId(action))) ? 'true' : 'false'"
              :data-diagnostic-severity="planningMode ? (resolveCnActionDiagnostic(action)?.severity ?? '') : ''"
              :data-diagnostic-code="planningMode ? (resolveCnActionDiagnostic(action)?.code ?? '') : ''"
              :data-cursor-active="
                isActionActiveAtTimelineCursor(action) ? 'true' : 'false'
              "
              :data-selected="
                selectedActionIdSet.has(planningEditActionId(action)) ? 'true' : 'false'
              "
              :data-lane-id="lane.id"
              :data-readiness-status="getActionReadiness(action).status"
              :data-readiness-executable="
                getActionReadiness(action).executable ? 'true' : 'false'
              "
              :data-derived-action-kind="action.derivedAction?.kind || ''"
              :data-parent-action-id="action.parentActionId || ''"
              :data-read-only="
                isSwitchTriggeredDerivedAction(action)||(action.sourceTriggeredFragment&&!action.pairedJointAttack) ? 'true' : 'false'
              "
              :data-status-generation-status="
                action.statusGeneration?.status || ''
              "
              :data-generated-effect-count="
                action.statusGeneration?.summary?.generatedEffectCount ?? 0
              "
              :data-batch-id="action.generationBatch?.batchId || ''"
              :data-attack-group-id="action.attackGroupId || ''"
              :data-attack-sequence-index="action.attackSequenceIndex || ''"
              :data-attack-sequence-total="action.attackSequenceTotal || ''"
              :data-batch-highlight="
                isActionInSelectedBatch(action) ? 'true' : 'false'
              "
              :data-edit-focused="isActionEditFocused(action)"
              :data-edit-focus-field="getActionEditFocusField(action)"
              :data-edit-focus-label="getActionEditFocusLabel(action)"
              :data-edit-focus-source="getActionEditFocusSource(action)"
              :data-edit-focus-summary="getActionEditFocusSummary(action)"
              data-testid="workbench-timeline-action"
              :data-cn-tooltip="formatTimelineActionTitle(action) || undefined"
              :aria-label="formatTimelineActionTitle(action)"
              tabindex="0"
              @click.stop="handleActionClick($event, action)"
              @contextmenu.prevent.stop="
                openEditableActionContextMenu($event, action)
              "
              @keydown.enter.prevent="handleActionSelect($event, action)"
              @keydown.left.prevent="nudgeEditableAction($event, action, -1)"
              @keydown.right.prevent="nudgeEditableAction($event, action, 1)"
              @keydown.delete.prevent="deleteEditableActionSelection(action)"
              @keydown.backspace.prevent="deleteEditableActionSelection(action)"
              @pointerdown.stop="beginEditableDrag($event, action)"
            >
              <img
                v-if="!planningMode && resolveWorkbenchActionVisualIdentity(action).iconUrl"
                class="action-kind-icon action-image-icon"
                :src="resolveWorkbenchActionVisualIdentity(action).iconUrl"
                alt=""
                aria-hidden="true"
              />
              <component
                v-else-if="!planningMode"
                :is="actionIconComponent(action)"
                class="action-kind-icon"
                aria-hidden="true"
              />
              <span
                v-if="planningMode && resolveCnActionFormPresentation(action)?.topMark"
                class="cn-action-form-topmark"
                :class="[
                  `is-${resolveCnActionFormPresentation(action).topMark}`,
                  {
                    'is-below-warning': resolveCnActionFormPresentation(action).topMarkPlacement === 'below-warning',
                    'is-beside-warning': resolveCnActionFormPresentation(action).topMarkPlacement === 'beside-warning',
                    'is-ultra-narrow': resolveCnActionFormPresentation(action).ultraNarrow,
                  },
                ]"
                :data-topmark-placement="resolveCnActionFormPresentation(action).topMarkPlacement || 'top'"
                data-testid="cn-action-form-topmark"
                aria-hidden="true"
              >
                <span v-if="resolveCnActionFormPresentation(action).topMark === 'dot' || resolveCnActionFormPresentation(action).topMark === 'dot-bar'" class="cn-form-top-dot" />
                <span v-if="resolveCnActionFormPresentation(action).topMark === 'bar' || resolveCnActionFormPresentation(action).topMark === 'dot-bar'" class="cn-form-top-bar" />
                <span
                  v-for="tickIndex in (resolveCnActionFormPresentation(action).topTicks ?? 0)"
                  :key="tickIndex"
                  class="cn-form-top-tick"
                />
              </span>
              <span class="action-block-copy">
                <template v-if="planningMode && resolveCnActionFormPresentation(action)">
                  <span
                    v-if="resolveCnActionFormPresentation(action).badgeText"
                    class="cn-action-form-badge"
                    :class="`is-${resolveCnActionFormPresentation(action).badgeTone}`"
                    data-testid="cn-action-form-badge"
                    aria-hidden="true"
                  >{{ resolveCnActionFormPresentation(action).badgeText }}</span>
                  <strong v-if="resolveCnActionFormPresentation(action).labelText">{{ resolveCnActionFormPresentation(action).labelText }}</strong>
                </template>
                <strong v-else>{{ actionLabel(action) }}</strong>
                <small v-if="!planningMode && actionDetail(action)">{{
                  actionDetail(action)
                }}</small>
              </span>
              <span
                v-if="planningMode && resolveCnActionDiagnostic(action)"
                class="cn-diagnostic-badge"
                :class="resolveCnActionDiagnostic(action).severity === 'uncertain' ? 'is-uncertain' : 'is-rejected'"
                data-testid="cn-action-diagnostic-badge"
                aria-hidden="true"
              >{{ resolveCnActionDiagnostic(action).severity === 'uncertain' ? '?' : '!' }}</span>
              <span v-else-if="planningMode && action.timing?.status==='computed' && !action.displayTimingPending && action.completion?.status==='damage-interrupted'"
                class="cn-damage-warning" data-testid="cn-action-damage-warning" :data-cn-tooltip="action.completion.label || undefined" aria-label="动作被打断，部分伤害未打出">!</span>
              <button
                v-if="
                  isTimelineActionResultEditVisible(action) &&
                  !isSwitchTriggeredDerivedAction(action)
                "
                class="timeline-action-result-edit-button"
                type="button"
                data-cn-tooltip="编辑结果"
                aria-label="编辑结果"
                data-testid="workbench-timeline-edit-result-action"
                :data-action-id="
                  getTimelineActionResultEditCommand(action).actionId
                "
                :data-state-point-id="
                  getTimelineActionResultEditCommand(action).statePointId
                "
                :disabled="!getTimelineActionResultEditCommand(action).enabled"
                @click.stop="focusTimelineActionResult(action)"
                @pointerdown.stop
              >
                <EditPen class="timeline-action-result-edit-icon" />
              </button>
              <span
                 v-if="planningMode && (action.timingWarning || planningConflictIds.has(planningEditActionId(action)))"
                 class="overlap-badge" data-testid="cn-action-conflict-warning" :data-cn-tooltip="(action.timingWarning || planningPreview?.error) || undefined"
              >冲突</span>
              <span
                v-if="overlapActionIds.has(action.id)"
                class="overlap-badge"
                data-testid="workbench-action-overlap-warning"
              >
                重叠
              </span>
              <span
                v-if="action.insertion?.autoDelayed"
                class="auto-delay-badge"
                data-testid="workbench-action-insert-delay-badge"
              >
                推迟
              </span>
              <button
                v-if="!planningMode && !isSwitchTriggeredDerivedAction(action)"
                class="duration-handle"
                type="button"
                data-testid="workbench-action-duration-handle"
                :data-action-id="action.id"
                aria-label="调整动作持续时间"
                @click.stop
                @pointerdown.stop="beginResize($event, action)"
              />
            </div>

            <button
              v-for="interval in lane.effectIntervals"
              :key="interval.timelineLayoutKey"
              class="effect-interval"
              :class="[
                'target-' + interval.targetKind,
                {
                  selected: interval.intervalId === selectedEffectIntervalId || selectedReviewIds.includes(interval.reviewId),
                  'cn-review-interaction': interval.reviewId,
                  persistent: interval.persistent,
                  active: interval.activeAtScenarioEnd,
                },
              ]"
              type="button"
              :style="effectIntervalStyle(interval, lane)"
              :data-cn-tooltip="formatEffectIntervalTitle(interval) || undefined"
              :aria-label="formatEffectIntervalTitle(interval)"
              :data-interval-id="interval.intervalId"
              :data-review-id="interval.reviewId"
              :data-effect-id="interval.effectId"
              :data-source-element-id="interval.sourceIdentity?.elementId ?? ''"
              :data-target-kind="interval.targetKind"
              :data-target-id="interval.targetId"
              :data-source-action-id="interval.sourceActionId || ''"
              :data-start-ms="interval.startMs"
              :data-end-ms="interval.endMs"
              :data-start-frame-index="interval.reviewId ? msToFrame(interval.startMs) : interval.startFrame"
              :data-end-frame-index="interval.reviewId ? msToFrame(interval.endMs) : interval.endFrame"
              :data-icon-name="interval.icon || ''"
              :data-confidence="interval.confidence || ''"
              :data-tracking-status="interval.trackingStatus || ''"
              :data-source-status="interval.sourceStatus || ''"
              :data-effect-slot="interval.timelineSlot ?? 0"
              :data-applied-to-calculators="
                interval.appliedToCalculators ? 'true' : 'false'
              "
              :data-lifecycle-event-count="interval.lifecycleEvents.length"
              :data-initial-stacks="interval.initialStacks"
              :data-final-stacks="interval.finalStacks"
              :data-peak-stacks="interval.peakStacks"
              :data-max-stacks="interval.maxStacks"
              :data-selected="
                interval.intervalId === selectedEffectIntervalId
                  ? 'true'
                  : 'false'
              "
              data-testid="workbench-timeline-effect-interval"
              @click.stop="selectEffectInterval(interval)"
              @keydown.enter.prevent="selectEffectInterval(interval)"
              @keydown.space.prevent="selectEffectInterval(interval)"
              @pointerdown.stop
            >
              <span class="effect-interval-glyph">
                {{ effectIntervalGlyph(interval) }}
              </span>
              <span class="effect-interval-label">
                {{ interval.effectName || interval.effectId }}
              </span>
              <small v-if="interval.reviewId">{{ interval.finalStacks }}层</small>
              <span
                v-else
                v-if="
                  formatEffectIntervalStatus(interval) || interval.maxStacks > 1
                "
                class="effect-interval-meta"
              >
                <small v-if="formatEffectIntervalStatus(interval)">
                  {{ formatEffectIntervalStatus(interval) }}
                </small>
                <small v-if="interval.maxStacks > 1">
                  {{ interval.peakStacks }}/{{ interval.maxStacks }}
                </small>
              </span>
              <i
                v-for="event in interval.reviewId ? [] : interval.lifecycleEvents.slice(1)"
                :key="event.eventId"
                class="effect-lifecycle-marker"
                :class="[
                  'event-' + String(event.type).toLowerCase(),
                  {
                    gain: Number(event.stackChange) > 0,
                    consume: Number(event.stackChange) < 0,
                  },
                ]"
                :style="effectLifecycleMarkerStyle(event, interval)"
                :data-cn-tooltip="formatEffectLifecycleMarkerTitle(event, interval) || undefined"
                :data-effect-event-id="event.eventId"
                :data-effect-event-type="event.type"
                :data-effect-operation="event.operation || ''"
                :data-before-stacks="
                  Number(event.stackBefore ?? event.before?.stacks ?? 0)
                "
                :data-after-stacks="
                  Number(event.stackAfter ?? event.after?.stacks ?? 0)
                "
                :data-time-ms="event.timeMs"
                data-testid="workbench-effect-lifecycle-marker"
              />
            </button>
          </div>
        </div>
        <div
          v-if="!exportMode && !compactPlanning"
          class="timeline-scrollbar-clearance track-clearance"
          :style="timelineTrackStyle"
          aria-hidden="true"
          data-testid="workbench-timeline-track-scrollbar-clearance"
        />
      </div>
    </div>

    <CnTimelineMarksTrack
      v-if="compactPlanning && cnOverlayLayers?.marks && cnTimelineOverlays"
      ref="marksTrackRef"
      :mark-tracks="cnTimelineOverlays.markTracks || []"
      :enemy-debuffs="cnVisibleEnemyDebuffs"
      :duration-ms="durationMs"
      :track-style="timelineTrackStyle"
      :playhead-ms="timelineCursor.timeMs"
      :compact="cnTrackDensity === 'compact'"
      :actors="actors"
      :selected-focus="cnFocusItem"
      @scroll-x="synchronizeTimelineScroll('marks', $event)"
      @select-mark="handleSelectCnMark($event)"
      @select-buff="handleSelectCnBuff($event)"
    />

    <CnSyncResourceCurves
      v-if="compactPlanning && !exportMode && cnResourceCurves"
      ref="syncCurvesRef"
      :resource-curves="cnResourceCurves"
      :special-resource-curves="cnSpecialResourceCurves"
      :special-resource-is-baseline="cnSpecialResourceIsBaseline"
      :actions="actions"
      :duration-ms="durationMs"
      :track-style="timelineTrackStyle"
      :playhead-ms="timelineCursor.timeMs"
      :actors="actors"
      :collapsed="cnCurvesCollapsed"
      :status="cnCurvesStatus"
      @update:collapsed="emit('update:cnCurvesCollapsed', $event)"
      @scroll-x="synchronizeTimelineScroll('curves', $event)"
    />

    <div
      v-if="compactPlanning && !exportMode && timelineLanes.length > 0"
      v-show="hasHorizontalOverflow"
      class="cn-unified-hscroll"
      data-testid="cn-unified-hscroll"
    >
      <div class="cn-unified-hscroll-spacer" aria-hidden="true" />
      <div
        ref="unifiedHScrollRef"
        class="cn-unified-hscroll-viewport"
        data-testid="cn-unified-hscroll-viewport"
        aria-label="时间轴水平滚动条"
        @scroll="synchronizeTimelineScroll('hscroll')"
      >
        <div class="cn-unified-hscroll-track" :style="timelineTrackStyle" />
      </div>
    </div>

    <div v-if="timelineLanes.length === 0" class="empty-lane">
      暂无时间轴动作
    </div>

    <Teleport to="body">
      <div v-if="editedPetEnergy" class="cn-pet-energy-backdrop" :data-theme="petEnergyTarget.theme"
        @click.self="closePetEnergy">
        <section ref="petEnergyDialog" class="cn-pet-energy-dialog" role="dialog" aria-modal="true"
          aria-labelledby="cn-pet-energy-heading" tabindex="-1" data-testid="cn-pet-energy-popover">
          <header>
            <h3 id="cn-pet-energy-heading">{{ editedPetEnergy.petName }} · 初始能量</h3>
            <button ref="petEnergyClose" type="button" aria-label="关闭" @click="closePetEnergy">✕</button>
          </header>
          <CnLevelSliderInput :model-value="editedPetEnergy.initialSp"
            :min="0" :max="editedPetEnergy.maxSp" :step="0.5" unit="SP"
            input-test-id="cn-pet-energy-input" slider-test-id="cn-pet-energy-slider"
            input-aria-label="奇波初始能量数值" slider-aria-label="奇波初始能量滑条"
            :presets="[
              { label: '0', value: 0 },
              { label: '50%', value: editedPetEnergy.maxSp / 2 },
              { label: '满能', value: editedPetEnergy.maxSp },
            ]"
            @update:model-value="commitPetEnergy"
          />
        </section>
      </div>
      <div
        v-if="editedSpecialResource"
        class="cn-pet-energy-backdrop"
        :data-theme="specialResourceModalTheme"
        data-testid="cn-special-resource-backdrop"
        @click.self="closeSpecialResourceModal"
      >
        <section
          ref="specialResourceDialog"
          class="cn-pet-energy-dialog cn-special-resource-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cn-special-resource-heading"
          tabindex="-1"
          data-testid="cn-special-resource-dialog"
        >
          <header>
            <h3 id="cn-special-resource-heading">
              {{ editedSpecialResource.characterName }} · 初始{{ editedSpecialResource.name }}
            </h3>
            <button
              ref="specialResourceClose"
              type="button"
              aria-label="关闭"
              data-testid="cn-special-resource-close"
              @click="closeSpecialResourceModal"
            >
              ✕
            </button>
          </header>
          <p class="cn-special-resource-hint" data-testid="cn-special-resource-hint">
            满值不代表已进入与君结缘
          </p>
          <div
            class="cn-special-resource-slider-wrap"
            @input.capture="onSpecialResourceRawInput"
            @click.capture="onSpecialResourcePresetClick"
            @keydown.enter="onSpecialResourceInputEnter"
          >
            <CnLevelSliderInput
              :model-value="specialResourceDraftValue"
              :min="editedSpecialResource.min"
              :max="editedSpecialResource.capacity"
              :step="1"
              :allow-empty="true"
              input-test-id="cn-special-resource-input"
              slider-test-id="cn-special-resource-slider"
              :input-aria-label="`初始${editedSpecialResource.name}数值`"
              :slider-aria-label="`初始${editedSpecialResource.name}滑条`"
              :presets="[
                { label: String(editedSpecialResource.min), value: editedSpecialResource.min },
                { label: String(Math.round((editedSpecialResource.min + editedSpecialResource.capacity) / 2)), value: Math.round((editedSpecialResource.min + editedSpecialResource.capacity) / 2) },
                { label: String(editedSpecialResource.capacity), value: editedSpecialResource.capacity },
              ]"
              @update:model-value="onSpecialResourceSliderUpdate"
            />
          </div>
          <p
            v-if="specialResourceError"
            class="cn-special-resource-error"
            role="alert"
            data-testid="cn-special-resource-error"
          >
            {{ specialResourceError }}
          </p>
          <footer class="cn-special-resource-actions">
            <button
              type="button"
              class="cn-special-resource-btn"
              data-testid="cn-special-resource-cancel"
              @click="closeSpecialResourceModal"
            >
              取消
            </button>
            <button
              type="button"
              class="cn-special-resource-btn is-primary"
              data-testid="cn-special-resource-confirm"
              @mousedown.prevent
              @click="confirmSpecialResourceModal"
            >
              确认
            </button>
          </footer>
        </section>
      </div>
      <div
        v-if="cnSlotReorderGhost"
        class="cn-slot-reorder-ghost"
        :data-theme="cnSlotReorderGhost.theme"
        :style="cnSlotReorderGhost.style"
        data-testid="cn-slot-reorder-ghost"
        aria-hidden="true"
      >
        <div class="cn-reorder-ghost-rail">
          <svg viewBox="0 0 8 14" width="8" height="14" aria-hidden="true">
            <circle cx="2" cy="2.5" r="1.15" />
            <circle cx="6" cy="2.5" r="1.15" />
            <circle cx="2" cy="7" r="1.15" />
            <circle cx="6" cy="7" r="1.15" />
            <circle cx="2" cy="11.5" r="1.15" />
            <circle cx="6" cy="11.5" r="1.15" />
          </svg>
        </div>
        <div class="cn-reorder-ghost-body">
          <div class="cn-reorder-ghost-top">
            <span class="cn-reorder-ghost-energy">⚡ {{ cnSlotReorderGhost.initialEnergy }}/{{ cnSlotReorderGhost.maxEnergy }}</span>
            <span v-if="cnSlotReorderGhost.level != null" class="cn-reorder-ghost-lv">Lv.{{ cnSlotReorderGhost.level }}</span>
          </div>
          <div class="cn-reorder-ghost-id">
            <span class="cn-reorder-ghost-avatar" :class="{ 'is-fallback': !cnSlotReorderGhost.avatarUrl }">
              <img
                v-if="cnSlotReorderGhost.avatarUrl"
                :src="cnSlotReorderGhost.avatarUrl"
                alt=""
              />
              <template v-else>{{ cnSlotReorderGhost.initial }}</template>
            </span>
            <strong class="cn-reorder-ghost-name">{{ cnSlotReorderGhost.characterName }}</strong>
          </div>
          <div class="cn-reorder-ghost-hint">正在调序 · 松手放置</div>
        </div>
      </div>
      <div
        v-if="cnActionDragGhost"
        class="cn-action-drag-ghost"
        :class="[
          cnActionDragGhost.snapKind ? `is-snap-${cnActionDragGhost.snapKind}` : '',
          cnActionDragGhost.handoffState ? `is-state-${cnActionDragGhost.handoffState}` : '',
          { 'is-out-of-bounds': cnActionDragGhost.outOfBounds },
        ]"
        :data-theme="cnActionDragGhost.theme"
        :data-snap-kind="cnActionDragGhost.snapKind || ''"
        :data-handoff-state="cnActionDragGhost.handoffState || ''"
        :data-out-of-bounds="cnActionDragGhost.outOfBounds ? 'true' : 'false'"
        :style="cnActionDragGhost.style"
        data-testid="cn-action-drag-ghost"
        aria-hidden="true"
      >
        <div class="cn-action-drag-ghost-top">
          <span class="cn-action-drag-ghost-title">
            <span
              v-if="cnActionDragGhost.formBadge"
              class="cn-action-form-badge"
              :class="`is-${cnActionDragGhost.formBadgeTone}`"
              data-testid="cn-action-drag-ghost-form-badge"
              aria-hidden="true"
            >{{ cnActionDragGhost.formBadge }}</span>
            <strong class="cn-action-drag-ghost-name">{{ cnActionDragGhost.label }}</strong>
          </span>
          <span class="cn-action-drag-ghost-time">{{ cnActionDragGhost.outOfBounds ? '将还原' : cnActionDragGhost.timeText }}</span>
        </div>
        <div class="cn-action-drag-ghost-sub">
          <span v-if="cnActionDragGhost.outOfBounds" class="cn-action-drag-ghost-oob">已拖出时间轴 · 松手将取消还原</span>
          <span v-else-if="cnActionDragGhost.snapText" class="cn-action-drag-ghost-snap">{{ cnActionDragGhost.snapText }}</span>
          <span v-else-if="cnActionDragGhost.altDisabled" class="cn-action-drag-ghost-hint">Alt 已解除磁吸 · 自由对齐</span>
          <span v-else class="cn-action-drag-ghost-hint">松手落位 · Alt 解除磁吸 · Esc 取消</span>
        </div>
      </div>
    </Teleport>

    <!-- Dense ♦ Hit Candidate Picker Popover (§2.3) -->
    <Teleport to="body">
      <div
        v-if="cnHitCandidatePopover"
        ref="cnHitCandidatePopoverRef"
        class="cn-hit-candidate-popover cn-compact-workbench"
        :data-theme="cnHitCandidatePopover.theme"
        :style="cnHitCandidatePopoverStyle"
        role="dialog"
        aria-label="此处命中候选"
        data-testid="cn-hit-candidate-popover"
        @keydown="handleCnHitCandidateKeydown"
      >
        <CnWorkbenchTooltip :theme="cnHitCandidatePopover.theme" />
        <header class="cn-hit-cand-head">
          <strong>此处 {{ cnHitCandidatePopover.candidates.length }} 笔命中</strong>
          <span v-if="cnHitCandidatePopover.totalDamage != null" class="cn-hit-cand-total mono">
            合计 {{ Math.round(cnHitCandidatePopover.totalDamage).toLocaleString('zh-CN') }}
          </span>
          <button
            type="button"
            class="cn-hit-cand-close"
            aria-label="关闭候选命中列表"
            @click="closeCnHitCandidatePopover(true)"
          >
            ×
          </button>
        </header>
        <ul class="cn-hit-cand-list" role="listbox" aria-label="重叠命中列表">
          <li
            v-for="(cand, idx) in cnHitCandidatePopover.candidates"
            :key="`${cand.snapshotIndex ?? idx}:${cand.hitKey}`"
            class="cn-hit-cand-item"
          >
            <button
              type="button"
              role="option"
              class="cn-hit-cand-btn"
              :class="{ 'is-closest': idx === cnHitCandidatePopover.closestIndex }"
              :aria-selected="idx === cnHitCandidatePopover.focusIndex"
              :data-closest="idx === cnHitCandidatePopover.closestIndex ? 'true' : undefined"
              :data-hit-key="cand.hitKey"
              :data-snapshot-index="cand.snapshotIndex ?? ''"
              :data-time-ms="cand.timeMs"
              data-testid="cn-hit-candidate-option"
              @click="pickCnHitCandidate(cand)"
            >
              <span class="cn-hit-cand-time-col mono">
                <span class="cn-hit-cand-time">{{ (cand.timeMs / 1000).toFixed(3) }}s</span>
                <span class="cn-hit-cand-ord" data-testid="cn-hit-candidate-ordinal">
                  {{ formatCnHitCandidateOrdinal(cand, idx) }}
                </span>
              </span>
              <span class="cn-hit-cand-copy">
                <span class="cn-hit-cand-title-row">
                  <strong>{{ cand.skillName || '攻击命中' }}</strong>
                  <span
                    v-if="idx === cnHitCandidatePopover.closestIndex"
                    class="cn-hit-cand-closest-badge"
                    data-testid="cn-hit-candidate-closest-badge"
                  >
                    最近
                  </span>
                </span>
                <small>{{ [cand.ownerName, cand.targetName].filter(Boolean).join(' · ') }}</small>
              </span>
              <strong class="cn-hit-cand-dmg mono">
                {{ cand.damage != null && Number.isFinite(Number(cand.damage)) ? Math.round(Number(cand.damage)).toLocaleString('zh-CN') : '—' }}
              </strong>
            </button>
            <button
              type="button"
              class="cn-hit-cand-graph-btn"
              data-testid="cn-hit-candidate-graph-btn"
              :aria-label="`查看 ${(cand.timeMs / 1000).toFixed(3)}s 命中来源图`"
              :data-cn-tooltip="'查看伤害来源图'"
              @click.stop="openCnHitCandidateGraph(cand, $event)"
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <circle cx="3.2" cy="8" r="2" fill="currentColor" />
                <circle cx="12.5" cy="3.8" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4" />
                <circle cx="12.5" cy="12.2" r="1.8" fill="none" stroke="currentColor" stroke-width="1.4" />
                <path d="M5.2 7.1L10.7 4.6M5.2 8.9L10.7 11.4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
              </svg>
            </button>
          </li>
        </ul>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import {getWorkbenchCharacterPortraitUrl,getWorkbenchLiveAssetUrl,getWorkbenchLiveSoulessenceIconUrl} from '../../data/cnCharacterPortraits';
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  ref,
  watch,
} from 'vue';
import {
  Aim,
  ArrowLeft,
  ArrowRight,
  Clock,
  Connection,
  EditPen,
  Histogram,
  Lightning,
  Minus,
  Plus,
  StarFilled,
  Switch,
  Timer,
  VideoPause,
  VideoPlay,
  WarningFilled,
} from '@element-plus/icons-vue';
import {
  DEFAULT_TIMELINE_ACTION_DURATION_MS,
  resolveTimelineActionLaneId,
} from './timelineDiagnostics';
import {projectCnPlanningDragDisplay} from './cnPlanningDragDisplay';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import {
  getCnPlanningActionPresentation,
  lookupCnStaticActionBestCutoffMs,
  projectCnHandoffRuler,
  resolveCnActionSwitchSnapPoints,
  resolveCnCooldownReadySnapPoints,
  resolveCnNextPresentationHint,
  resolveCnStaticHandoffGuide,
  snapCnHandoffRuler,
  snapCnPlanningInputMs,
} from '../../domain/cnPlanningTimeline';
import { lookupCnStaticHandoffEntry } from '../../domain/cnStaticHandoffCatalog';
import { formatStat } from './cnDisplayFormat';
import { formatCnActionDiagnosticText } from './cnWorkbenchStateHelpers';
import CnLevelSliderInput from './CnLevelSliderInput.vue';
import { useCnLoadoutModalFocus } from './CnDirectLoadoutModal.vue';
import {
  WORKBENCH_FRAME_MS,
  frameToMs,
  formatFrameTime,
  msToFrame,
  snapMsToFrame,
} from '../../domain/timebase';
import { createWorkbenchMainFlowActionSurface } from './workbenchMainFlowActions';
import { createWorkbenchRuntimeReviewContextView } from './workbenchFlowModel';
import {
  WORKBENCH_TIMELINE_ENTRY_MIME,
  canDropCnPlanningEntry,
  createWorkbenchTimelineBatchLaneMovePlan,
  createWorkbenchTimelineEntry,
  isWorkbenchTimelineEntryAllowedInLane,
  parseWorkbenchTimelineEntry,
  resolveWorkbenchTimelineLaneKind,
  serializeWorkbenchTimelineEntry,
} from '../../domain/workbenchTimelineEntry';
import { resolveWorkbenchActionVisualIdentity } from '../../domain/workbenchActionVisualIdentity';
import { resolveVerifiedActionRuntimeResolution } from './verifiedActionMechanicsTrace';
import { projectTimelineStateDisplaySeries } from '../../simulation/projection/projectTimelineStateDisplaySeries';
import { readCnSpecialResourceCurveAt } from '../../simulation/projection/cnTimelineOverlayProjection';
import {
  classifyCnHandoffState,
  formatCnHandoffPointLabel,
  formatCnHandoffPreservedEffectsSummary,
  hasCnVerifiedEffectSafe,
  isCnDeveloperPlaceholderName,
  resolveCnBuffEffectiveProvider,
  resolveCnBuffEndReason,
  resolveCnBuffProviderName,
  resolveCnDodgeAttackPresentation,
  resolveCnPerfectParryPresentation,
  resolveCnPublicBetaDerivedActionLabel,
  sanitizeCnHandoffRuler,
} from './cnCoreBuffPresentation';
import { isSwitchTriggeredDerivedAction } from '../../simulation/generation/switchTriggeredActionGeneration';
import TimelineInitialEnergyInput from './TimelineInitialEnergyInput.vue';
import CnTimelineBuffBand from './CnTimelineBuffBand.vue';
import CnTimelineCooldownRail from './CnTimelineCooldownRail.vue';
import CnTimelineMarksTrack from './CnTimelineMarksTrack.vue';
import CnSyncResourceCurves from './CnSyncResourceCurves.vue';
import CnWorkbenchTooltip from './CnWorkbenchTooltip.vue';
import CnLaneHeaderControls from './CnLaneHeaderControls.vue';
import TimelineOperationAxis from './TimelineOperationAxis.vue';
import {
  WORKBENCH_TIMELINE_BASE_PIXELS_PER_SECOND,
  WORKBENCH_TIMELINE_DURATION_OPTIONS_MS,
  createWorkbenchTimelineTicks,
} from '../../domain/workbenchTimelineDuration';

const TimelineSwitchEventMarker = defineAsyncComponent(
  () => import('./TimelineSwitchEventMarker.vue')
);

const MIN_ACTION_DURATION_MS = WORKBENCH_FRAME_MS;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;
const CN_COMPACT_ACTION_MIN_WIDTH_PX = 8;
const TIMELINE_LANE_MIN_HEIGHT_PX = 100;
const TIMELINE_ACTOR_LANE_MIN_HEIGHT_PX = 164;
const TIMELINE_EMPTY_KIBO_LANE_HEIGHT_PX = 64;
const TIMELINE_CURVE_LANE_HEIGHT_PX = 44;
const TIMELINE_TUNING_MARK_LANE_HEIGHT_PX = 28;
const TIMELINE_TUNING_MARK_EMPTY_HEIGHT_PX = 36;
const TIMELINE_ACTION_TOP_PX = 29;
const TIMELINE_ACTOR_ACTION_TOP_PX = 61;
const TIMELINE_ACTION_HEIGHT_PX = 42;
const TIMELINE_ACTION_SLOT_GAP_PX = 4;
const TIMELINE_COOLDOWN_GAP_PX = 6;
const TIMELINE_COOLDOWN_HEIGHT_PX = 16;
const TIMELINE_EFFECT_TOP_PX = 8;
const TIMELINE_EFFECT_INTERVAL_HEIGHT_PX = 16;
const TIMELINE_EFFECT_INTERVAL_GAP_PX = 3;
const TIMELINE_EFFECT_SECTION_GAP_PX = 8;
const TIMELINE_LANE_GAP_PX = 3;
const TIMELINE_DATA_GAP_PX = 10;
const ACTION_ICON_COMPONENTS = Object.freeze({
  skill: Lightning,
  kiboEvent: StarFilled,
  enemyEvent: WarningFilled,
  resource: Histogram,
  switch: Switch,
  wait: Timer,
  annotation: EditPen,
});
const playbackRangeModeOptions = [
  { key: 'axis', label: '全轴' },
  { key: 'section', label: '区段' },
];
const LOADOUT_SLOT_DEFINITIONS = Object.freeze([
  { key: 'weapon', label: '武器', kind: 'equipment' },
  { key: 'top', label: '上装', kind: 'equipment' },
  { key: 'bottom', label: '下装', kind: 'equipment' },
  { key: 'earring', label: '耳环', kind: 'equipment' },
  { key: 'ring', label: '戒指', kind: 'equipment' },
  { key: 'soulessenceId', label: '灵子', kind: 'soulessence' },
]);
const actionPlacementModeOptions = Object.freeze([
  { key: 'free', label: '自由', title: '按指定位置自由排轴' },
  {
    key: 'assisted',
    label: '辅助',
    title: '提交时按已知冲突建议合法位置',
  },
]);

const props = defineProps({
  actors: {
    type: Array,
    required: true,
  },
  planningMode: {
    type: Boolean,
    default: false,
  },
  compactPlanning: Boolean,
  cnTimelineOverlays: { type: Object, default: null },
  cnResourceCurves: { type: Object, default: null },
  cnDefaultHits: { type: Array, default: null },
  cnOverlayLayers: {
    type: Object,
    default: () => ({ hits: true, buffs: true, cooldowns: true, marks: true, internalBuffs: false }),
  },
  cnTrackDensity: { type: String, default: 'standard' },
  cnFocusItem: { type: Object, default: null },
  cnCurvesCollapsed: { type: Boolean, default: false },
  planningSwitchMarkers: {type:Array,default:()=>[]},
  cnHandoffGuides: { type: Array, default: () => [] },
  cnHandoffPrefixKey: { type: String, default: '' },
  cnHandoffPrefixKeys: { type: Array, default: () => [] },
  cnStaticHandoffCatalog: { type: Boolean, default: false },
  cnStaticHandoffHints: { type: Array, default: () => [] },
  cnPlanningBaseline: { type: Object, default: null },
  cnPlanningBaselinesByCharacter: { type: Object, default: null },
  cnSettledReport: { type: Object, default: null },
  firstLethal: { type: Object, default: null },
  clockBasis: { type: String, default: 'elapsed' },
  planningPreview: {type:Object,default:null},
  planningConflicts: {type:Array,default:() => []},
  cnActionDiagnosticsById: { type: [Object, Map], default: null },
  planningContextKey: {type:String,default:''},
  zoomResetKey: {type:String,default:''},
  characters: {
    type: Array,
    default: () => [],
  },
  enemy: {
    type: Object,
    default: null,
  },
  timelineTopology: {
    type: Object,
    default: null,
  },
  kibos: {
    type: Array,
    default: () => [],
  },
  loadoutDetailCatalog: {
    type: Object,
    default: null,
  },
  actions: {
    type: Array,
    required: true,
  },
  timelineEntryCatalog: {
    type: Array,
    default: () => [],
  },
  timelineEntryDefaultActorId: {
    type: String,
    default: '',
  },
  externalTimelineEntryDrag: {
    type: Object,
    default: null,
  },
  actionPlacementMode: {
    type: String,
    default: 'free',
  },
  actionPlacementProposal: {
    type: Object,
    default: null,
  },
  actionPlacementPreview: {
    type: Object,
    default: null,
  },
  activeActorCharacterId: {
    type: [Number, String],
    default: '',
  },
  threeValueCurveFramework: {
    type: Object,
    default: () => ({
      stateCurves: {
        tracks: [],
      },
    }),
  },
  runtimeStateCurves: {
    type: Object,
    default: () => ({
      enemy: { points: [] },
      resources: { curvesByActor: [], curvesByKibo: [] },
    }),
  },
  tuningMarkCurveProjection: {
    type: Object,
    default: () => ({
      status: 'verified-tuning-mark-curves-unavailable',
      tracks: [],
      visibleTracks: [],
      summary: { profileCount: 0, visibleTrackCount: 0 },
      applied: false,
    }),
  },
  verifiedCombatRuntime: {
    type: Object,
    default: null,
  },
  controlledActorTimeline: {
    type: Object,
    default: () => ({
      initialActor: null,
      finalActor: null,
      transitions: [],
      intervals: [],
    }),
  },
  runtimeStatePointContexts: {
    type: Array,
    default: () => [],
  },
  durationMs: {
    type: Number,
    required: true,
  },
  cursorFrameIndex: {
    type: Number,
    default: 0,
  },
  playbackRunning: {
    type: Boolean,
    default: false,
  },
  playbackRate: {
    type: Number,
    default: 1,
  },
  playbackRangeMode: {
    type: String,
    default: 'axis',
  },
  playbackRange: {
    type: Object,
    default: () => ({ startFrame: 0, endFrame: 0 }),
  },
  selectedActionId: {
    type: String,
    required: true,
  },
  selectedActionIds: {
    type: Array,
    default: () => [],
  },
  actionRelations: {
    type: Array,
    default: () => [],
  },
  cycleBoundaries: {
    type: Array,
    default: () => [],
  },
  selectedCycleBoundaryId: {
    type: String,
    default: '',
  },
  selectedCycleSection: {
    type: Object,
    default: null,
  },
  selectedActionRelationId: {
    type: String,
    default: '',
  },
  actionEffectRelationGraph: {
    type: Object,
    default: null,
  },
  selectedActionEffectRelationId: {
    type: String,
    default: '',
  },
  effectIntervals: {
    type: Array,
    default: () => [],
  },
  selectedEffectIntervalId: {
    type: String,
    default: '',
  },
  boxSelectionMode: {
    type: Boolean,
    default: false,
  },
  flowModel: {
    type: Object,
    default: null,
  },
  mainFlowCommandSurface: {
    type: Object,
    default: null,
  },
  actionEditFocus: {
    type: Object,
    default: null,
  },
  selectedStateCurvePointId: {
    type: String,
    default: '',
  },
  runtimeFocusSource: {
    type: String,
    default: '',
  },
  exportMode: {
    type: Boolean,
    default: false,
  },
  stateCurveFocusMode: {
    type: String,
    default: 'all',
  },
  stateCurveLayerFilters: {
    type: Object,
    default: () => ({
      applied: true,
      candidate: true,
      sampled: false,
      placeholder: false,
    }),
  },
  stateCurveTrackFilters: {
    type: Object,
    default: () => ({}),
  },
  timelineDiagnostics: {
    type: Object,
    default: () => ({
      overlapActionIds: [],
      overlaps: [],
      overlapCount: 0,
    }),
  },
  actionReadinessTimeline: {
    type: Object,
    default: () => ({ actions: [], cooldownWindows: [] }),
  },
  planningReview: { type: Object, default: null },
  clockTrace: { type: Object, default: null },
  clockSkillNames: { type: Object, default: null },
  recordedPauseWindows: { type: Array, default: () => [] },
  selectedReviewIds: { type: Array, default: () => [] },
  initialEnergyEditing: {
    type: Boolean,
    default: false,
  },
  snapMs: {
    type: Number,
    default: WORKBENCH_FRAME_MS,
  },
  cnLaneHeaders: {
    type: Array,
    default: null,
  },
  cnStanceWindows: {
    type: Array,
    default: () => [],
  },
  cnSpecialResourceCurves: {
    type: Array,
    default: () => [],
  },
  cnSpecialResourceIsBaseline: {
    type: Boolean,
    default: false,
  },
  cnCurvesStatus: {
    type: String,
    default: 'ready',
  },
  cnReorderDisabled: {
    type: Boolean,
    default: false,
  },
  cnPetEnergyContextKey: { type: String, default: '' },
  cnEnergyDisabled: {
    type: Boolean,
    default: false,
  },
  openingCharacterId: {
    type: Number,
    default: null,
  },
  cnPlanningReport: {
    type: Object,
    default: null,
  },
  cnPlanningReportCurrent: {
    type: Boolean,
    default: false,
  },
  cnPlanningSourceSnapshotId: {
    type: String,
    default: '',
  },
});

const emit = defineEmits([
  'select-action',
  'select-identity',
  'delete-action',
  'update-action-time',
  'update-action-duration',
  'move-selected-actions',
  'shift-selected-actions',
  'delete-selected-actions',
  'open-action-context-menu',
  'select-action-group',
  'select-action-relation',
  'select-action-effect-relation',
  'select-effect-interval',
  'select-timeline-review',
  'select-focus-item',
  'open-hit-graph',
  'update:cnCurvesCollapsed',
  'update-cn-initial-energy',
  'update-cn-pet-initial-energy',
  'update-cn-special-resource',
  'open-cn-drawer',
  'open-cn-panel-detail',
  'reorder-cn-team-slot',
  'open-action-relation-context-menu',
  'select-cycle-boundary',
  'update-cycle-boundary',
  'open-cycle-boundary-context-menu',
  'toggle-box-selection-mode',
  'create-action-relations',
  'select-state-curve-point',
  'select-timeline-frame',
  'toggle-timeline-playback',
  'step-timeline-frame',
  'update-playback-rate',
  'update-playback-range-mode',
  'update-duration',
  'dispatch-flow-action',
  'update-state-curve-layer-filter',
  'update-state-curve-track-filter',
  'update-state-curve-focus-mode',
  'insert-timeline-entry',
  'open-loadout-picker',
  'update-action-placement-mode',
  'preview-action-placement',
  'clear-action-placement-preview',
  'refresh-library-drop',
  'update-initial-energy',
]);
const laneRef = ref(null);
const timelineShellRef = ref(null);
const slotViewportHeight = ref(0);
const viewportClientWidth = ref(0);
const compactScaleRightGutterPx = ref(0);
const scaleViewportRef = ref(null);
const timelineViewportRef = ref(null);
const unifiedHScrollRef = ref(null);
watch([timelineShellRef, timelineViewportRef, () => props.compactPlanning], ([shell, viewport, compact], _, onCleanup) => {
  if (!compact) {
    compactScaleRightGutterPx.value = 0;
    return;
  }
  const syncShellMetrics = () => {
    if (shell) {
      slotViewportHeight.value = shell.clientHeight ?? 0;
      compactScaleRightGutterPx.value = Math.max(0, (shell.offsetWidth ?? 0) - (shell.clientWidth ?? 0));
    }
    if (viewport) viewportClientWidth.value = viewport.clientWidth ?? 0;
  };
  syncShellMetrics();
  if (typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(entries => {
    for (const entry of entries) {
      if (entry.target === shell) {
        slotViewportHeight.value = entry.contentRect.height;
        compactScaleRightGutterPx.value = Math.max(0, (shell.offsetWidth ?? 0) - (shell.clientWidth ?? 0));
      }
      if (entry.target === viewport) viewportClientWidth.value = entry.contentRect.width;
    }
  });
  if (shell) observer.observe(shell);
  if (viewport) observer.observe(viewport);
  onCleanup(() => observer.disconnect());
}, { flush: 'post' });
const laneRowRefs = new Map();
const dragState = ref(null);
let dragPreviewFrame=null,pendingDragPreview=null;
let edgeScrollFrame=null,zoomSequence=0;
// Drag anchors always use the committed actions. Only rendering consumes the
// live core projection, so a delayed reply cannot apply the pointer delta twice.
function applyCnDraggedStaticPresentation(action, baseAction, liveActions) {
  if (!props.planningMode || !dragState.value?.moved || !isDraggingAction(action.id)) {
    return action;
  }
  if (action.type !== 'skill' || action.sourceTriggeredFragment || action.derivedReadonly) {
    return action;
  }
  if (action.startMs === baseAction.startMs) {
    return action;
  }
  const sourceSnapshotId = props.cnPlanningSourceSnapshotId || CN_PUBLIC_BETA_SOURCE_ID;
  const inputSkillId = Number(baseAction.inputSkillId ?? baseAction.skillId);
  const characterId = Number(
    baseAction.actorCharacterId ??
      (typeof baseAction.actorId === 'string' && baseAction.actorId.startsWith('actor-')
        ? baseAction.actorId.slice(6)
        : NaN)
  );
  if (!Number.isSafeInteger(inputSkillId) || !Number.isSafeInteger(characterId)) {
    return action;
  }
  const actionKind = baseAction.inputActionKind ?? baseAction.actionKind;
  const report = props.cnPlanningReport ?? null;
  const stanceWindows = report
    ? report.stanceWindows
    : (props.cnStanceWindows?.length ? props.cnStanceWindows : undefined);
  const hint = resolveCnNextPresentationHint({
    actions: liveActions,
    report,
    current: Boolean(props.cnPlanningReportCurrent && report),
    stanceWindows,
    targetStartMs: snapCnPlanningInputMs(action.startMs),
    actorId: baseAction.actorId ?? `actor-${characterId}`,
    characterId,
    skillId: inputSkillId,
    actionKind,
    gesture: baseAction.chargeDurationMs > 0 ? 'hold' : 'tap',
    sourceSnapshotId,
    prefixKey: props.cnHandoffPrefixKey || undefined,
    actionId: baseAction.id,
    baseline: props.cnPlanningBaseline,
    baselinesByCharacter: props.cnPlanningBaselinesByCharacter,
  });
  if (hint) {
    const derivedDurationMs =
      Number.isFinite(hint.bestCutoffDeltaMs) && hint.bestCutoffDeltaMs > 0
        ? hint.bestCutoffDeltaMs
        : (Number.isFinite(hint.naturalDurationMs) && hint.naturalDurationMs > 0
            ? hint.naturalDurationMs
            : null);
    return {
      ...action,
      skillId: hint.skillId,
      display: hint.display,
      name: hint.display.variantName ?? action.name,
      timelineName: hint.display.variantName ?? action.timelineName,
      provisionalDerived: true,
      presentationHint: hint,
      ...(derivedDurationMs != null
        ? {
            optimalDisplayCutoffMs: derivedDurationMs,
            displayDurationMs: derivedDurationMs,
            displayNaturalDurationMs: derivedDurationMs,
          }
        : {}),
    };
  }
  const wasDerived = Boolean(
    action.provisionalDerived ||
      action.display?.badge ||
      baseAction.provisionalDerived ||
      baseAction.display?.badge ||
      (baseAction.inputSkillId != null && Number(baseAction.skillId) !== inputSkillId) ||
      (action.inputSkillId != null && Number(action.skillId) !== inputSkillId)
  );
  if (!wasDerived) {
    return action;
  }
  const basePresentation = getCnPlanningActionPresentation(
    inputSkillId,
    0,
    null,
    sourceSnapshotId,
    inputSkillId
  );
  const baseCutoff = lookupCnStaticActionBestCutoffMs({
    sourceSnapshotId,
    characterId,
    skillId: inputSkillId,
    formIndex: 0,
    actionKind,
  });
  const baseDurationMs =
    Number.isFinite(baseCutoff?.bestCutoffDeltaMs) && baseCutoff.bestCutoffDeltaMs > 0
      ? baseCutoff.bestCutoffDeltaMs
      : (Number.isFinite(baseCutoff?.naturalStopDeltaMs) && baseCutoff.naturalStopDeltaMs > 0
          ? baseCutoff.naturalStopDeltaMs
          : null);
  const revertedName =
    basePresentation.display?.variantName ??
    basePresentation.display?.familyName ??
    basePresentation.standardName ??
    basePresentation.name ??
    baseAction.timelineName;
  return {
    ...action,
    skillId: inputSkillId,
    display: basePresentation.display ?? null,
    name: revertedName,
    timelineName: revertedName,
    provisionalDerived: false,
    presentationHint: null,
    ...(baseDurationMs != null
      ? {
          optimalDisplayCutoffMs: baseDurationMs,
          displayDurationMs: baseDurationMs,
          displayNaturalDurationMs: baseDurationMs,
        }
      : {}),
  };
}

const displayedActions=computed(()=>{
  if(!props.planningMode)return props.actions;
  const projected=new Map((props.planningPreview?.actions??props.actions).map(a=>[a.id,a]));
  const exact=props.planningPreview?.status==='ready'&&props.planningPreview.reportKey===props.planningPreview.key;
  const shiftedActions=props.actions.map(base=>{
    if(base.sourceTriggeredFragment&&exact)return projected.get(base.id)??null;
    const action=projected.get(base.id)??base;
    const dragId=base.sourceTriggeredFragment?base.sourceInputActionId:base.id;
    return {...action,startMs:base.startMs+(isDraggingAction(dragId)?dragState.value.currentOffsetMs:0)};
  }).filter(Boolean);
  const actions = dragState.value?.moved
    ? shiftedActions.map(action => {
        const base = actionsById.value.get(action.id) ?? action;
        return applyCnDraggedStaticPresentation(action, base, shiftedActions);
      })
    : shiftedActions;
  for(const action of projected.values())if((props.planningPreview?.kind==='insert'||action.sourceTriggeredFragment)&&!props.actions.some(base=>base.id===action.id))actions.push(action);
  const useDragDisplay = props.planningPreview?.active||dragState.value?.moved||actions.some(a=>a.timing?.status==='stale');
  if (!useDragDisplay) return actions;
  const confirmed = props.planningPreview?.status==='ready'&&actions.every(a=>a.startMs===projected.get(a.id)?.startMs);
  return projectCnPlanningDragDisplay(actions, { confirmed }).map(action => {
    const base = projected.get(action.id);
    const matchesSettledOptimal = Boolean(
      confirmed &&
      action.timing?.status === 'computed' &&
      base &&
      Number.isFinite(base.displayDurationMs) &&
      action.displayDurationMs === base.displayDurationMs
    );
    return matchesSettledOptimal ? { ...action, displayTimingPending: false } : action;
  });
});
const showOperationAxis = computed(() => props.cnOverlayLayers?.operations !== false);
const operationAxisRef = ref(null);
const isOperationAxisHeightFrozen = computed(() =>
  Boolean(dragState.value?.moved || props.externalTimelineEntryDrag?.active)
);
function openOperationAxisLegendPopover(event) {
  operationAxisRef.value?.openAllInputsPopover?.(event?.currentTarget ?? null);
}
const operationActors = computed(() => {
  const teamSlots = props.planningMode && props.timelineTopology?.teamSlots;
  return teamSlots ? teamSlots.map(slot => props.actors.find(actor => actor.characterId === slot.characterId) ?? null) : props.actors;
});
const planningConflictIds=computed(()=>{
  const preview=props.planningPreview;
  return new Set(preview?.status==='blocked'?[...(preview.actionIds??[]),
    ...props.actions.filter(a=>preview.error?.includes(a.id)).map(a=>a.id)]:[]);
});
function isPlanningPreviewChanged(action){
  if(!props.planningMode||!props.planningPreview?.active)return false;
  const base=actionsById.value.get(action.id);
  return !base||base.startMs!==action.startMs||base.durationMs!==action.durationMs||base.skillId!==action.skillId;
}
const externalDropTargetLaneId = ref('');
const timelineShelfEntryDrag = ref(null);
const timelineEntryPlacementPreviewKey = ref('');
const resizeState = ref(null);
const boxSelectionState = ref(null);
const cycleBoundaryDragState = ref(null);
const timelineCursorDragState = ref(null);
const suppressClickActionId = ref('');
function computeCompactFitZoom(durationMs, viewWidthPx) {
  const safeDurationMs = Math.max(1000, Number(durationMs) || 15000);
  const safeWidth = Number(viewWidthPx) || 0;
  if (safeWidth <= 120) return 1;
  const baseWidthPx = (safeDurationMs / 1000) * WORKBENCH_TIMELINE_BASE_PIXELS_PER_SECOND;
  if (!(baseWidthPx > 0)) return 1;
  const raw = safeWidth / baseWidthPx;
  const stepped = Math.floor(raw / ZOOM_STEP) * ZOOM_STEP;
  return clampNumber(stepped, 0.5, 4);
}
const userCustomizedZoom = ref(false);
const timelineZoom = ref(
  props.compactPlanning
    ? computeCompactFitZoom(props.durationMs, viewportClientWidth.value)
    : props.planningMode ? 4 : 1
);
watch(
  [() => props.compactPlanning, () => props.zoomResetKey, () => props.durationMs],
  ([compact, resetKey, dur], [prevCompact, prevResetKey, prevDur]) => {
    if (!compact) return;
    if (compact !== prevCompact || resetKey !== prevResetKey) {
      userCustomizedZoom.value = false;
      timelineZoom.value = computeCompactFitZoom(dur, viewportClientWidth.value);
      return;
    }
    if (dur !== prevDur && !userCustomizedZoom.value) {
      timelineZoom.value = computeCompactFitZoom(dur, viewportClientWidth.value);
    }
  },
);
watch(viewportClientWidth, width => {
  if (!props.compactPlanning || userCustomizedZoom.value || !(width > 120)) return;
  timelineZoom.value = computeCompactFitZoom(props.durationMs, width);
});
const mainFlowActionSurface = computed(() =>
  createWorkbenchMainFlowActionSurface({
    mainFlowCommandSurface: props.mainFlowCommandSurface,
  })
);
const placementPreviewStatusClass = computed(() =>
  props.actionPlacementPreview?.proposal?.status
    ? 'status-' + props.actionPlacementPreview.proposal.status
    : ''
);
const showSuggestedPlacementGuide = computed(() => {
  const proposal = props.actionPlacementPreview?.proposal;
  return (
    props.actionPlacementMode === 'assisted' &&
    proposal?.committable &&
    Number(proposal.suggestedStartMs) !== Number(proposal.requestedStartMs)
  );
});
const placementPreviewRequestedFrameLabel = computed(() => {
  const timeMs = props.actionPlacementPreview?.proposal?.requestedStartMs;
  return Number.isFinite(Number(timeMs))
    ? String(msToFrame(Number(timeMs))) + 'F'
    : '';
});
const placementPreviewSuggestedFrameLabel = computed(() => {
  const timeMs = props.actionPlacementPreview?.proposal?.suggestedStartMs;
  return Number.isFinite(Number(timeMs))
    ? String(msToFrame(Number(timeMs))) + 'F'
    : '';
});

const ticks = computed(() => {
  return createWorkbenchTimelineTicks({
    durationMs: props.durationMs,
    pixelsPerSecond: WORKBENCH_TIMELINE_BASE_PIXELS_PER_SECOND,
    zoom: timelineZoom.value,
  });
});
const timelineCursor = computed(() => {
  const maxFrameIndex = Math.max(0, msToFrame(props.durationMs));
  const frameIndex = clampNumber(
    Math.round(Number(props.cursorFrameIndex) || 0),
    0,
    maxFrameIndex
  );
  const timeMs = frameToMs(frameIndex);
  return {
    frameIndex,
    maxFrameIndex,
    timeMs,
    xPercent: clampPercent((timeMs / props.durationMs) * 100),
  };
});
const timelineCursorStyle = computed(() => ({
  left: `${timelineCursor.value.xPercent}%`,
}));
const controlledActorAtCursor = computed(() => {
  const timeMs = timelineCursor.value.timeMs;
  const intervals = props.controlledActorTimeline?.intervals ?? [];
  const interval = intervals.find(
    (item, index) =>
      timeMs >= numberOrZero(item.startMs) &&
      (timeMs < numberOrZero(item.endMs) ||
        (index === intervals.length - 1 && timeMs === numberOrZero(item.endMs)))
  );
  return (
    interval?.actor ??
    props.controlledActorTimeline?.initialActor ??
    props.controlledActorTimeline?.finalActor ??
    null
  );
});

const dragInitialLaneId = computed(
  () => (dragState.value?.moved ? dragState.value.initialLaneId : null)
);
const dragTargetLaneId = computed(() =>
  dragState.value?.moved ? dragState.value.targetLaneId : null
);
const cnActorSlotCount = computed(() => {
  const heroLanes = timelineLanes.value.filter(lane => lane.kind === 'actor-action');
  return Math.max(heroLanes.length, props.cnLaneHeaders?.length ?? 0);
});

function cnLaneHeaderFor(lane) {
  const list = props.cnLaneHeaders;
  if (!Array.isArray(list) || !list.length) return null;
  const charId = lane?.identity?.characterId;
  if (charId != null) {
    const byChar = list.find(item => Number(item?.characterId) === Number(charId));
    if (byChar) return byChar;
  }
  const slotIdx = lane?.identity?.slotIndex;
  if (Number.isInteger(slotIdx)) {
    return list.find(item => Number(item?.slotIndex) === slotIdx) ?? list[slotIdx] ?? null;
  }
  return null;
}

const petEnergyTarget = ref(null);
const petEnergyDialog = ref(null);
const petEnergyClose = ref(null);
let petEnergyOpener = null;
const editedPetEnergy = computed(() => {
  const target = petEnergyTarget.value;
  if (!target || props.cnEnergyDisabled) return null;
  const current = props.cnLaneHeaders?.find(row => row.characterId === target.characterId)?.petEnergy;
  return current?.petId === target.petId ? current : null;
});

function petEnergyText(selection) {
  return `${formatStat(selection.initialSp)}/${formatStat(selection.maxSp)}`;
}

function openPetEnergy(lane, button) {
  const header = cnLaneHeaderFor(lane);
  if (!header?.petEnergy || props.cnEnergyDisabled) return;
  petEnergyOpener = button;
  petEnergyTarget.value = { characterId: header.characterId, petId: header.petEnergy.petId,
    theme: button.closest('[data-theme]')?.dataset.theme ?? 'light' };
}

function closePetEnergy() {
  petEnergyTarget.value = null;
}

function commitPetEnergy(value) {
  if (!editedPetEnergy.value) return;
  const { characterId, petId } = petEnergyTarget.value;
  emit('update-cn-pet-initial-energy', { characterId, petId, value });
}

watch(() => props.cnPetEnergyContextKey, closePetEnergy);
watch(editedPetEnergy, current => { if (!current) closePetEnergy(); });
useCnLoadoutModalFocus(petEnergyDialog, { initialFocus: petEnergyClose, opener: () => petEnergyOpener, close: closePetEnergy });

const specialResourceTarget = ref(null);
const specialResourceDialog = ref(null);
const specialResourceClose = ref(null);
const specialResourceDraftValue = ref(0);
const specialResourceDraftText = ref('0');
const specialResourceDirtyFromText = ref(false);
const specialResourceError = ref('');
const specialResourceModalTheme = ref('light');
let specialResourceOpener = null;
let specialResourceThemeObserver = null;

function resolveCnModalThemeSource(el = null) {
  return el?.closest?.('[data-theme]') ?? (typeof document !== 'undefined' ? document.documentElement : null);
}

function stopSpecialResourceThemeObserver() {
  if (specialResourceThemeObserver) {
    specialResourceThemeObserver.disconnect();
    specialResourceThemeObserver = null;
  }
}

function startSpecialResourceThemeObserver(openerEl = null) {
  stopSpecialResourceThemeObserver();
  const host = resolveCnModalThemeSource(openerEl);
  const readTheme = () => host?.getAttribute?.('data-theme') || (typeof document !== 'undefined' ? document.documentElement?.getAttribute?.('data-theme') : null) || 'light';
  specialResourceModalTheme.value = readTheme();
  if (typeof MutationObserver === 'undefined' || !host) return;
  specialResourceThemeObserver = new MutationObserver(() => {
    specialResourceModalTheme.value = readTheme();
  });
  specialResourceThemeObserver.observe(host, { attributes: true, attributeFilter: ['data-theme'] });
}

function cnSpecialResourceForLane(lane) {
  if (!lane || lane.kind !== 'actor-action' || !lane.actorId) return null;
  const header = cnLaneHeaderFor(lane);
  const specs = header?.specialResources;
  if (!Array.isArray(specs) || !specs.length) return null;
  const spec = specs[0];
  const editableInitial = spec.editableInitial !== false;
  const charId = Number(header.characterId ?? lane.identity?.characterId);
  const curve = (props.cnSpecialResourceCurves ?? []).find(
    c =>
      Number(c.elementId) === Number(spec.elementId) &&
      (c.actorId === lane.actorId || Number(c.characterId) === charId),
  ) ?? null;
  const cursorTimeMs = timelineCursor.value.timeMs;
  if (!editableInitial) {
    if (props.cnSpecialResourceIsBaseline || !curve) return null;
    const rawCurrent = readCnSpecialResourceCurveAt(curve, cursorTimeMs);
    return {
      elementId: spec.elementId,
      name: spec.name,
      shortName: String(spec.name || '缘').slice(0, 1),
      min: Number(spec.min ?? 0),
      capacity: Number(spec.capacity ?? 100),
      editableInitial: false,
      initial: null,
      current: rawCurrent == null ? null : Number(rawCurrent),
      isBaseline: false,
      cursorTimeMs,
    };
  }
  const isBaseline = Boolean(props.cnSpecialResourceIsBaseline || !curve);
  const current = isBaseline
    ? Number(spec.initial ?? 0)
    : Number(readCnSpecialResourceCurveAt(curve, cursorTimeMs) ?? spec.initial ?? 0);
  return {
    elementId: spec.elementId,
    name: spec.name,
    shortName: String(spec.name || '缘').slice(0, 1),
    min: Number(spec.min ?? 0),
    capacity: Number(spec.capacity ?? 100),
    editableInitial: true,
    initial: Number(spec.initial ?? 0),
    current,
    isBaseline,
    cursorTimeMs,
  };
}

const editedSpecialResource = computed(() => {
  const target = specialResourceTarget.value;
  if (!target || props.cnEnergyDisabled) return null;
  const header = props.cnLaneHeaders?.find(row => Number(row?.characterId) === Number(target.characterId));
  const spec = header?.specialResources?.find(s => Number(s.elementId) === Number(target.elementId));
  if (!spec || spec.editableInitial === false) return null;
  return {
    characterId: Number(header.characterId),
    characterName: header.characterName || target.characterName || '角色',
    elementId: Number(spec.elementId),
    name: spec.name,
    min: Number(spec.min ?? 0),
    capacity: Number(spec.capacity ?? 100),
    initial: Number(spec.initial ?? 0),
  };
});

function validateSpecialResourceText(rawText, min, capacity) {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) return { valid: false, error: `请输入 ${min}–${capacity} 之间的整数` };
  if (!/^-?\d+$/.test(trimmed)) return { valid: false, error: `仅支持 ${min}–${capacity} 之间的整数` };
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > capacity) {
    return { valid: false, error: `数值需在 ${min}–${capacity} 范围内` };
  }
  return { valid: true, value: parsed, error: '' };
}

function openSpecialResourceModal(lane, payload = {}) {
  const header = cnLaneHeaderFor(lane);
  const spec = payload?.resource ?? header?.specialResources?.[0] ?? null;
  if (!header || !spec || spec.editableInitial === false || props.cnEnergyDisabled) return;
  specialResourceOpener = payload?.openerEl ?? null;
  const initialVal = Math.round(Number(spec.initial ?? spec.min ?? 0));
  specialResourceDraftValue.value = initialVal;
  specialResourceDraftText.value = String(initialVal);
  specialResourceDirtyFromText.value = false;
  specialResourceError.value = '';
  specialResourceTarget.value = {
    characterId: Number(header.characterId),
    characterName: header.characterName || lane.name || '角色',
    elementId: Number(spec.elementId),
  };
  startSpecialResourceThemeObserver(specialResourceOpener);
}

function closeSpecialResourceModal() {
  specialResourceTarget.value = null;
  specialResourceError.value = '';
  specialResourceDirtyFromText.value = false;
  stopSpecialResourceThemeObserver();
}

function onSpecialResourceRawInput(event) {
  const el = event?.target;
  if (!el) return;
  if (el.type === 'range') {
    const val = Number(el.value);
    specialResourceDirtyFromText.value = false;
    specialResourceDraftValue.value = val;
    specialResourceDraftText.value = String(val);
    specialResourceError.value = '';
    return;
  }
  if (el.type === 'number' || el.classList?.contains?.('cn-slider-number')) {
    const raw = String(el.value ?? '');
    specialResourceDirtyFromText.value = true;
    specialResourceDraftText.value = raw;
    const edited = editedSpecialResource.value;
    if (edited) {
      const check = validateSpecialResourceText(raw, edited.min, edited.capacity);
      specialResourceError.value = check.valid ? '' : check.error;
      if (check.valid) specialResourceDraftValue.value = check.value;
    }
  }
}

function onSpecialResourcePresetClick(event) {
  const btn = event?.target?.closest?.('.cn-slider-preset');
  if (!btn) return;
  specialResourceDirtyFromText.value = false;
  specialResourceError.value = '';
}

function onSpecialResourceInputEnter(event) {
  const tag = event?.target?.tagName;
  if (tag !== 'INPUT') return;
  event.preventDefault();
  event.stopPropagation();
  confirmSpecialResourceModal();
}

function onSpecialResourceSliderUpdate(value) {
  const edited = editedSpecialResource.value;
  if (specialResourceDirtyFromText.value && edited) {
    const check = validateSpecialResourceText(specialResourceDraftText.value, edited.min, edited.capacity);
    if (!check.valid) {
      specialResourceError.value = check.error;
      return;
    }
  }
  if (value === '' || value === null || value === undefined) {
    specialResourceDraftText.value = '';
    specialResourceDraftValue.value = '';
    if (edited) specialResourceError.value = `请输入 ${edited.min}–${edited.capacity} 之间的整数`;
    return;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return;
  specialResourceDraftValue.value = num;
  specialResourceDraftText.value = String(num);
  specialResourceError.value = '';
}

function confirmSpecialResourceModal() {
  const edited = editedSpecialResource.value;
  if (!edited) return;
  const check = validateSpecialResourceText(specialResourceDraftText.value, edited.min, edited.capacity);
  if (!check.valid) {
    specialResourceError.value = check.error;
    return;
  }
  emit('update-cn-special-resource', {
    characterId: edited.characterId,
    elementId: edited.elementId,
    value: check.value,
  });
  closeSpecialResourceModal();
}

watch(() => props.cnPetEnergyContextKey, closeSpecialResourceModal);
watch(editedSpecialResource, current => { if (!current) closeSpecialResourceModal(); });
useCnLoadoutModalFocus(specialResourceDialog, {
  initialFocus: specialResourceClose,
  opener: () => specialResourceOpener,
  close: closeSpecialResourceModal,
});

function emitCnLaneInitialEnergy(lane, value) {
  const characterId = lane?.identity?.characterId;
  if (characterId == null) return;
  emit('update-cn-initial-energy', { characterId: Number(characterId), value: Number(value) });
}

function emitCnLaneOpenDrawer(lane, payload = {}) {
  const characterId = lane?.identity?.characterId;
  if (characterId == null) return;
  emit('open-cn-drawer', {
    characterId: Number(characterId),
    tab: payload?.tab ?? 'role',
    equipSlotId: payload?.equipSlotId ?? null,
  });
}

const CN_SLOT_REORDER_THRESHOLD_PX = 4;
const cnSlotReorderState = ref(null);

function measureCnReorderSlotBounds() {
  const shell = timelineShellRef.value;
  if (!shell) return [];
  const labelEls = [...shell.querySelectorAll('[data-testid="workbench-timeline-lane-label"]')];
  const bySlot = new Map();
  for (const el of labelEls) {
    const kind = el.dataset.laneKind;
    if (kind !== 'actor-action' && kind !== 'actor-kibo') continue;
    const laneId = el.dataset.laneId;
    const lane = timelineLanes.value.find(item => item.id === laneId);
    const slotIndex = lane?.identity?.slotIndex;
    if (!Number.isInteger(slotIndex)) continue;
    const rect = el.getBoundingClientRect?.();
    if (!rect || rect.height <= 0) continue;
    const existing = bySlot.get(slotIndex);
    if (!existing) {
      bySlot.set(slotIndex, { slotIndex, top: rect.top, bottom: rect.bottom });
    } else {
      existing.top = Math.min(existing.top, rect.top);
      existing.bottom = Math.max(existing.bottom, rect.bottom);
    }
  }
  return [...bySlot.values()].sort((a, b) => a.slotIndex - b.slotIndex);
}

function measureCnReorderSourceLabelRect(fromIndex) {
  const shell = timelineShellRef.value;
  if (!shell) return null;
  const labelEls = [...shell.querySelectorAll('[data-testid="workbench-timeline-lane-label"][data-lane-kind="actor-action"]')];
  for (const el of labelEls) {
    const lane = timelineLanes.value.find(item => item.id === el.dataset.laneId);
    if (lane?.identity?.slotIndex === fromIndex) {
      const rect = el.getBoundingClientRect?.();
      if (rect && rect.height > 0) return rect;
    }
  }
  return null;
}

function resolveCnReorderTarget(fromIndex, clientY) {
  const bounds = measureCnReorderSlotBounds();
  if (!bounds.length) {
    return { targetIndex: fromIndex, dropPosition: null };
  }
  let hovered = bounds[bounds.length - 1].slotIndex;
  for (const item of bounds) {
    if (clientY <= item.bottom) {
      hovered = item.slotIndex;
      break;
    }
  }
  if (clientY < bounds[0].top) hovered = bounds[0].slotIndex;
  if (hovered === fromIndex) {
    return { targetIndex: fromIndex, dropPosition: null };
  }
  return {
    targetIndex: hovered,
    dropPosition: hovered < fromIndex ? 'before' : 'after',
  };
}

function beginCnSlotReorder(fromIndex, event) {
  if (!props.compactPlanning || props.cnReorderDisabled || cnActorSlotCount.value < 2) return;
  if (!Number.isInteger(fromIndex)) return;
  cancelCnSlotReorder();
  const startY = Number(event?.clientY ?? 0);
  const srcRect = measureCnReorderSourceLabelRect(fromIndex);
  const bounds = measureCnReorderSlotBounds();
  const width = srcRect?.width > 0 ? Math.round(srcRect.width) : 198;
  const height = srcRect?.height > 0 ? Math.round(srcRect.height) : (props.cnTrackDensity === 'compact' ? 74 : 94);
  const left = srcRect ? Math.round(srcRect.left) : 0;
  const grabOffsetY = srcRect
    ? Math.max(8, Math.min(height - 8, startY - srcRect.top))
    : Math.round(height / 2);
  const minTop = bounds.length ? bounds[0].top - 16 : 8;
  const maxBottom = bounds.length ? bounds[bounds.length - 1].bottom + 16 : (typeof window !== 'undefined' ? window.innerHeight || 900 : 900) - 8;
  const theme = timelineShellRef.value?.closest?.('[data-theme]')?.getAttribute?.('data-theme') || 'light';
  cnSlotReorderState.value = {
    active: true,
    dragging: false,
    fromIndex,
    targetIndex: fromIndex,
    dropPosition: null,
    pointerId: Number(event?.pointerId ?? 0),
    startY,
    clientY: startY,
    left,
    width,
    height,
    grabOffsetY,
    minTop,
    maxBottom,
    theme,
  };
  window?.addEventListener?.('pointermove', handleCnSlotReorderMove, { passive: false });
  window?.addEventListener?.('pointerup', completeCnSlotReorder);
  window?.addEventListener?.('pointercancel', cancelCnSlotReorder);
  window?.addEventListener?.('keydown', handleCnSlotReorderKeydown);
}

function handleCnSlotReorderMove(event) {
  const state = cnSlotReorderState.value;
  if (!state) return;
  if (event?.pointerId != null && state.pointerId && Number(event.pointerId) !== state.pointerId) return;
  const nextY = Number(event?.clientY ?? state.clientY);
  const isDragging = state.dragging || Math.abs(nextY - state.startY) >= CN_SLOT_REORDER_THRESHOLD_PX;
  if (!isDragging) return;
  event?.preventDefault?.();
  const { targetIndex, dropPosition } = resolveCnReorderTarget(state.fromIndex, nextY);
  cnSlotReorderState.value = {
    ...state,
    dragging: true,
    clientY: nextY,
    targetIndex,
    dropPosition,
  };
}

function completeCnSlotReorder(event) {
  const state = cnSlotReorderState.value;
  if (!state) return;
  if (event?.pointerId != null && state.pointerId && Number(event.pointerId) !== state.pointerId) return;
  const endY = event?.clientY != null ? Number(event.clientY) : state.clientY;
  const wasDragging = state.dragging || Math.abs(endY - state.startY) >= CN_SLOT_REORDER_THRESHOLD_PX;
  const resolved = wasDragging && event?.clientY != null
    ? resolveCnReorderTarget(state.fromIndex, endY)
    : { targetIndex: state.targetIndex, dropPosition: state.dropPosition };
  const fromIndex = state.fromIndex;
  const toIndex = resolved.targetIndex;
  cancelCnSlotReorder();
  if (wasDragging && Number.isInteger(toIndex) && toIndex !== fromIndex) {
    emit('reorder-cn-team-slot', { fromIndex, toIndex });
  }
}

function handleCnSlotReorderKeydown(event) {
  if (event?.key === 'Escape') {
    event.preventDefault();
    cancelCnSlotReorder();
  }
}

function cancelCnSlotReorder() {
  cnSlotReorderState.value = null;
  window?.removeEventListener?.('pointermove', handleCnSlotReorderMove);
  window?.removeEventListener?.('pointerup', completeCnSlotReorder);
  window?.removeEventListener?.('pointercancel', cancelCnSlotReorder);
  window?.removeEventListener?.('keydown', handleCnSlotReorderKeydown);
}

const cnSlotReorderGhost = computed(() => {
  const state = cnSlotReorderState.value;
  if (!state?.active || !state?.dragging) return null;
  const lane = timelineLanes.value.find(
    item => item.kind === 'actor-action' && item.identity?.slotIndex === state.fromIndex,
  );
  const header = lane ? cnLaneHeaderFor(lane) : null;
  const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
  const rawY = state.clientY - state.grabOffsetY;
  const minY = Math.max(4, state.minTop);
  const maxY = Math.max(minY, Math.min(vh - state.height - 4, state.maxBottom - state.height));
  const clampedY = Math.max(minY, Math.min(maxY, rawY));
  const characterName = header?.characterName || (lane?.actorId ? lane.name : '') || `位置 ${state.fromIndex + 1}`;
  const avatarUrl = lane?.identity?.avatarUrl || (lane?.identity?.characterId != null ? getWorkbenchCharacterPortraitUrl(lane.identity.characterId) : '');
  const initial = lane?.identity?.initial || characterName.slice(0, 1) || String(state.fromIndex + 1);
  const accentVar = lane ? cnLaneColorVar(lane) : '--slot-a';
  return {
    theme: state.theme,
    characterName,
    avatarUrl,
    initial,
    level: header?.level ?? null,
    initialEnergy: Number.isFinite(Number(header?.initialEnergy)) ? Math.round(Number(header.initialEnergy)) : 0,
    maxEnergy: Number.isFinite(Number(header?.maxEnergy)) ? Math.round(Number(header.maxEnergy)) : 100,
    style: {
      width: `${state.width}px`,
      height: `${state.height}px`,
      transform: `translate3d(${Math.round(state.left) + 14}px, ${Math.round(clampedY)}px, 0)`,
      '--ghost-accent': `var(${accentVar})`,
    },
  };
});

function isCnReorderDraggingLane(lane) {
  const state = cnSlotReorderState.value;
  if (!state?.active || !state?.dragging) return false;
  if (lane?.kind !== 'actor-action' && lane?.kind !== 'actor-kibo') return false;
  return lane?.identity?.slotIndex === state.fromIndex;
}

function isCnReorderDropBeforeLane(lane) {
  const state = cnSlotReorderState.value;
  if (!state?.active || !state?.dragging || state.dropPosition !== 'before') return false;
  return lane?.kind === 'actor-action' && lane?.identity?.slotIndex === state.targetIndex;
}

function isCnReorderDropAfterLane(lane) {
  const state = cnSlotReorderState.value;
  if (!state?.active || !state?.dragging || state.dropPosition !== 'after') return false;
  const slotIndex = lane?.identity?.slotIndex;
  if (slotIndex !== state.targetIndex) return false;
  const hasPairedKibo = timelineLanes.value.some(
    item => item.kind === 'actor-kibo' && item.identity?.slotIndex === slotIndex
  );
  return hasPairedKibo ? lane?.kind === 'actor-kibo' : lane?.kind === 'actor-action';
}

const cnLibraryDrag = computed(() => props.compactPlanning && props.externalTimelineEntryDrag?.active &&
  props.externalTimelineEntryDrag.entry ? props.externalTimelineEntryDrag : null);
const cnDropLaneIds = computed(() => {
  const drag = cnLibraryDrag.value;
  return new Set(drag ? timelineLanes.value.filter(lane => canDropCnPlanningEntry(drag.entry, lane, drag.sourceActorId)).map(lane => lane.id) : []);
});
const cnWrongDropLaneId = computed(() => cnLibraryDrag.value && !cnLibraryDrag.value.targetLaneId ? cnLibraryDrag.value.hoveredLaneId : '');
const cnDropTimeNearRight = computed(() => cnLibraryDrag.value?.targetLaneId && timelineViewportRef.value &&
  timelineViewportRef.value.getBoundingClientRect().right - cnLibraryDrag.value.clientX < 60);
const cnDragFeedbackStatus = computed(() => {
  if (cnWrongDropLaneId.value) return 'wrong-lane';
  if (cnLibraryDrag.value?.placementStatus === 'blocked') return 'blocked';
  return props.planningPreview?.status ?? (cnLibraryDrag.value ? 'targeting' : 'idle');
});
const cnLibraryDropInstruction = computed(() => {
  const drag = cnLibraryDrag.value;
  if (!drag) return '';
  if (drag.entry.type === 'switch') return '拖到要切入的角色轴';
  const actor = props.actors.find(item => item.id === drag.sourceActorId);
  return `请拖到${actor?.name ?? '当前角色'}的${drag.entry.type === 'kiboEvent' ? '奇波轴' : '角色轴'}`;
});
const CN_HANDOFF_INPUT_TYPES = Object.freeze({
  'normal-attack': 1,
  'charged-attack': 2,
  'star-skill': 3,
  ultimate: 4,
  dodge: 101,
  'perfect-parry': 209,
  'plunging-attack': 301,
});
function resolveCnActionHandoffSpec(action) {
  if (!action) return null;
  const actorId = action.actorId ?? (action.actorCharacterId != null ? `actor-${action.actorCharacterId}` : null);
  if (!actorId) return null;
  if (action.type === 'switch') {
    const targetActorId = action.targetActorId ?? (action.targetCharacterId != null ? `actor-${action.targetCharacterId}` : null);
    if (!targetActorId) return null;
    return { actorId, inputType: 'switch', targetActorId, gesture: 'command', heldSinceMs: null };
  }
  const actionKind = action.inputActionKind ?? action.actionKind;
  if (action.type === 'kiboEvent' || actionKind === 'pet-command') {
    const petLane = timelineLanes.value.find(lane => lane.kind === 'actor-kibo' && lane.actorId === actorId);
    const petId = petLane?.identity?.kiboId ?? null;
    const petInstanceId = action.petInstanceId ?? (petId != null ? `pet:${actorId}:${petId}` : null);
    if (!petInstanceId) return null;
    return { actorId, inputType: 'pet', petInstanceId, gesture: 'command', heldSinceMs: null };
  }
  const inputType = CN_HANDOFF_INPUT_TYPES[actionKind];
  const skillId = Number(action.inputSkillId ?? action.skillId);
  if (!inputType || !Number.isSafeInteger(skillId)) return null;
  return { actorId, inputType, skillId, gesture: 'tap', heldSinceMs: null };
}
function cnDragHandoffGuideQuality(guide) {
  if (!guide) return 0;
  if (guide.status === 'verified' && Number.isFinite(guide.safe?.inputAtMs)) return 4;
  if (hasCnVerifiedEffectSafe(guide)) return 3.5;
  if (guide.status === 'verified') return 3.2;
  if (guide.status === 'blocked') return 3;
  if (guide.status === 'candidate' && Number.isFinite(guide.safe?.inputAtMs)) return 2.5;
  if (guide.status === 'candidate') return 2;
  return 1;
}
function matchCnHandoffGuideForDrag({ guides, prefixKey, prefixKeys = [], nextSpec, excludedIds, referenceMs, minDraggedInitialStartMs = null }) {
  if (!nextSpec) return null;
  const semantic = props.actions
    .filter(action =>
      !action.sourceTriggeredFragment &&
      !action.derivedReadonly &&
      !action.nativePetAi &&
      !excludedIds?.has(action.id) &&
      !excludedIds?.has(planningEditActionId(action))
    )
    .filter(action => referenceMs == null || action.startMs <= referenceMs)
    .sort((a, b) => a.startMs - b.startMs);
  const lastSwitch = semantic.findLastIndex(action => action.type === 'switch');
  if (lastSwitch >= 0 && nextSpec.inputType !== 'pet') {
    const activeForegroundActorId =
      semantic[lastSwitch].targetActorId ??
      (semantic[lastSwitch].targetCharacterId != null ? `actor-${semantic[lastSwitch].targetCharacterId}` : null);
    if (activeForegroundActorId && activeForegroundActorId !== nextSpec.actorId) return null;
  }
  let predecessor = semantic.slice(lastSwitch + 1).findLast(action =>
    (action.type === 'skill' || action.type == null) &&
    (action.actorId ?? (action.actorCharacterId != null ? `actor-${action.actorCharacterId}` : null)) === nextSpec.actorId
  );
  if (!predecessor && lastSwitch >= 0 && nextSpec.inputType !== 'pet') {
    const sw = semantic[lastSwitch];
    predecessor = props.actions.find(action =>
      action &&
      action.sourceSwitchTriggerPhase === 'on-enter' &&
      action.sourceInputActionId === sw.id &&
      (action.actorId ?? (action.actorCharacterId != null ? `actor-${action.actorCharacterId}` : null)) === nextSpec.actorId
    ) ?? null;
  }
  const predecessorId = predecessor?.id ?? null;
  let liveMatch = null;
  const livePrefixValid = !predecessor || minDraggedInitialStartMs == null || minDraggedInitialStartMs > predecessor.startMs;
  if (guides?.length && livePrefixValid) {
    const defaultGesture = nextSpec.inputType === 'switch' || nextSpec.inputType === 'pet' ? 'command' : 'tap';
    const expectedGesture = nextSpec.gesture ?? defaultGesture;
    const expectedHeldSinceMs = nextSpec.heldSinceMs ?? null;
    const allowedPrefixKeys = prefixKeys?.length
      ? new Set([...prefixKeys, ...(prefixKey ? [prefixKey] : [])])
      : (prefixKey ? new Set([prefixKey]) : null);
    const matches = guides.filter(guide => {
      if (allowedPrefixKeys && !allowedPrefixKeys.has(guide.prefixKey)) return false;
      if (guide.actionId != null && excludedIds?.has(guide.actionId)) return false;
      if (guide.actorId !== nextSpec.actorId || (guide.actionId ?? null) !== predecessorId) return false;
      const next = guide.next;
      if (!next || next.actorId !== nextSpec.actorId || next.inputType !== nextSpec.inputType) return false;
      if ((next.gesture ?? defaultGesture) !== expectedGesture) return false;
      if ((next.heldSinceMs ?? null) !== expectedHeldSinceMs) return false;
      if (nextSpec.inputType === 'switch') return next.targetActorId === nextSpec.targetActorId;
      if (nextSpec.inputType === 'pet') return nextSpec.petInstanceId != null && next.petInstanceId === nextSpec.petInstanceId;
      return Number(next.skillId) === Number(nextSpec.skillId);
    });
    if (matches.length) {
      const unanchored = matches.find(guide => (guide.anchorMs ?? null) === null);
      if (unanchored) liveMatch = unanchored;
      else if (matches.length === 1) {
        const sole = matches[0];
        if (referenceMs == null || sole.anchorMs == null || referenceMs >= sole.anchorMs) {
          liveMatch = sole;
        }
      }
    }
  }
  const staticMatch = props.cnStaticHandoffCatalog && predecessor && nextSpec.inputType !== 'pet' && cnDragHandoffGuideQuality(liveMatch) < 4
    ? resolveCnStaticHandoffGuide({
        actions: semantic,
        projectedActions: props.actions,
        report: props.cnPlanningReportCurrent ? props.cnPlanningReport : null,
        baseline: props.cnPlanningBaseline,
        baselinesByCharacter: props.cnPlanningBaselinesByCharacter,
        sourceSnapshotId: props.cnPlanningSourceSnapshotId || undefined,
        actorId: nextSpec.actorId,
        handoffQuery: { actorId: nextSpec.actorId, actionId: predecessor.id, next: nextSpec },
        prefixKey: prefixKey || 'static-catalog',
        observationMs: props.durationMs,
      })
    : null;
  if (staticMatch?.skipVerification) {
    if (!liveMatch) return staticMatch;
    return {
      ...liveMatch,
      status: 'candidate',
      reason: staticMatch.reason,
      reasons: [...new Set([...(liveMatch.reasons ?? []), ...(staticMatch.reasons ?? [])])],
      naturalStopMs: liveMatch.naturalStopMs ?? staticMatch.naturalStopMs,
      safe: null,
      skipVerification: true,
    };
  }
  return cnDragHandoffGuideQuality(staticMatch) > cnDragHandoffGuideQuality(liveMatch)
    ? staticMatch
    : (liveMatch ?? staticMatch);
}
function computeDragHandoffRuler(state, rectWidth, referenceMs) {
  if (!props.planningMode || !state || state.outOfBounds || !props.durationMs || !rectWidth) {
    return { guide: null, ruler: null };
  }
  const hasHandoffSource = Boolean(
    props.cnHandoffGuides?.length ||
    props.cnStaticHandoffCatalog ||
    props.cnTimelineOverlays?.cooldownBars?.length ||
    props.actions.some(action => action?.type === 'switch' || (action?.inputActionKind ?? action?.actionKind) === 'dodge')
  );
  if (!hasHandoffSource) return { guide: null, ruler: null };
  const primary = actionsById.value.get(state.actionId);
  const nextSpec = resolveCnActionHandoffSpec(primary);
  if (!nextSpec) return { guide: null, ruler: null };
  const excludedIds = new Set(state.actionIds ?? [state.actionId]);
  const minDraggedInitialStartMs = Number.isFinite(state.minOffsetMs) ? -state.minOffsetMs : null;
  const guide = (props.cnHandoffGuides?.length || props.cnStaticHandoffCatalog)
    ? matchCnHandoffGuideForDrag({
        guides: props.cnHandoffGuides,
        prefixKey: props.cnHandoffPrefixKey,
        prefixKeys: props.cnHandoffPrefixKeys,
        nextSpec,
        excludedIds,
        referenceMs,
        minDraggedInitialStartMs,
      })
    : null;
  const dragType = primary?.type === 'switch'
    ? 'switch'
    : (nextSpec.inputType === 'pet' || primary?.type === 'kiboEvent' ? 'kiboEvent' : 'skill');
  const petLane = dragType === 'kiboEvent'
    ? timelineLanes.value.find(lane => lane.kind === 'actor-kibo' && lane.actorId === nextSpec.actorId)
    : null;
  const cooldownPoints = resolveCnCooldownReadySnapPoints({
    cooldownBars: props.cnTimelineOverlays?.cooldownBars ?? [],
    actions: props.actions,
    actorId: nextSpec.actorId,
    skillId: primary?.inputSkillId ?? primary?.skillId ?? nextSpec.skillId ?? null,
    actionKind: primary?.inputActionKind ?? primary?.actionKind ?? null,
    type: dragType,
    petId: petLane?.identity?.kiboId ?? null,
    excludedActionIds: excludedIds,
    durationMs: props.durationMs,
    sourceSnapshotId: props.cnPlanningSourceSnapshotId || undefined,
  });
  const switchPoints = resolveCnActionSwitchSnapPoints({
    actions: props.actions,
    projectedActions: props.actions,
    report: props.cnPlanningReportCurrent ? props.cnPlanningReport : null,
    type: dragType,
    actorId: nextSpec.actorId,
    targetActorId: nextSpec.targetActorId ?? null,
    excludedActionIds: excludedIds,
    referenceMs,
    durationMs: props.durationMs,
    sourceSnapshotId: props.cnPlanningSourceSnapshotId || undefined,
    guide,
  });
  const extraPoints = [...cooldownPoints, ...switchPoints];
  if (!guide && !extraPoints.length) return { guide: null, ruler: null };
  const ruler = sanitizeCnHandoffRuler(
    projectCnHandoffRuler({
      guide,
      staticHints: props.cnStaticHandoffHints,
      extraPoints,
      timeToPx: ms => (ms / props.durationMs) * rectWidth,
      minimumGapPx: 12,
    }),
    guide,
  );
  return { guide, ruler };
}
function cnHandoffMarkerPrimaryKind(marker) {
  const safe = marker?.points?.find(point => point.kind === 'safe');
  if (safe) return 'safe';
  const effectSafe = marker?.points?.find(point => point.kind === 'effectSafe');
  if (effectSafe) return 'effectSafe';
  const cooldownReady = marker?.points?.find(point => point.kind === 'cooldownReady');
  if (cooldownReady) return 'cooldownReady';
  const switchHandoff = marker?.points?.find(point => point.kind === 'switchHandoff');
  if (switchHandoff) return 'switchHandoff';
  return marker?.points?.[0]?.kind ?? 'earliest';
}
function cnHandoffMarkerKinds(marker) {
  const seen = [];
  for (const point of marker?.points ?? []) {
    if (point?.kind && !seen.includes(point.kind)) seen.push(point.kind);
  }
  return seen.length ? seen : ['earliest'];
}
function formatCnHandoffSnapBanner(snap) {
  if (!snap) return '';
  return classifyCnHandoffState(null, snap).bannerText;
}
function formatCnHandoffMarkerSummary(marker) {
  const points = marker?.points ?? [];
  if (!points.length) return '';
  if (points.length === 1) {
    const sole = points[0];
    if (sole.kind === 'earliest' && sole.snapEligible === false) {
      return '最早可断（待核）';
    }
    return formatCnHandoffPointLabel(sole);
  }
  const kinds = cnHandoffMarkerKinds(marker);
  const allCoincident = points.every(point => !point.deltaMs);
  if (allCoincident && kinds.length === 2 && kinds.includes('earliest') && kinds.includes('sustained')) {
    const sustained = points.find(point => point.kind === 'sustained');
    const sec = `${(marker.inputAtMs / 1000).toFixed(2)}s`;
    const suffix = points.some(point => point.snapEligible) ? '' : '（待核）';
    return `最早/${sustained?.label ?? '持续'} ${sec}${suffix}`;
  }
  const parts = [];
  const seen = new Set();
  for (const point of points) {
    const deltaText = point.deltaMs ? `(${point.deltaMs > 0 ? '+' : ''}${point.deltaMs}ms)` : '';
    const token = `${formatCnHandoffPointLabel(point)}${deltaText}`;
    if (seen.has(token)) continue;
    seen.add(token);
    parts.push(token);
  }
  return parts.join(' · ');
}
function formatCnHandoffMarkerTooltip(marker, guide = null) {
  const preservedSummary = formatCnHandoffPreservedEffectsSummary(guide);
  return (marker?.points ?? []).map(point => {
    const label = formatCnHandoffPointLabel(point);
    const sec = `${(point.inputAtMs / 1000).toFixed(2)}s`;
    const delta = point.deltaMs ? ` (${point.deltaMs > 0 ? '+' : ''}${point.deltaMs}ms)` : '';
    if (point.kind === 'effectSafe') {
      return preservedSummary
        ? `${label} · ${sec}${delta} · ${preservedSummary}`
        : `${label} · ${sec}${delta}`;
    }
    if (point.kind === 'earliest') {
      const warn = point.snapEligible === false
        ? ' · 未核验（不磁吸）'
        : ' · 可能丢后端伤';
      return `${label} · ${sec}${delta}${warn}`;
    }
    return `${label} · ${sec}${delta}`;
  }).join('\n');
}
function estimateCnHandoffLabelWidthPx(text, { mono = false } = {}) {
  let width = 12;
  for (const ch of String(text ?? '')) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 0x2e80) width += mono ? 11.5 : 10.5;
    else if (ch === ' ') width += 3.5;
    else width += mono ? 7.2 : 6.2;
  }
  return Math.ceil(width);
}
function computeCnHandoffMarkerLayouts({ markers = [], laneId = '', trackWidth = 0, snapped = null, alignPill = null }) {
  if (!markers.length) return { layouts: [], alignPillLeftOffsetPx: 4 };
  const lane = timelineLanes.value.find(item => item.id === laneId);
  const isTopLane = timelineLanes.value[0]?.id === laneId;
  const laneActionTop = lane ? getTimelineActionTop(lane, 0) : 34;
  const canUseSecondRow = laneActionTop >= 33;
  const rowOccupied = [[], []];
  const glyphOccupied = [[], []];
  const overlapsAny = (intervals, left, right, pad = 2) =>
    intervals.some(([a, b]) => left < b + pad && right > a - pad);
  const cursorXPx = isTopLane && trackWidth > 0
    ? (clampPercent(timelineCursor.value.xPercent) / 100) * trackWidth
    : null;
  const cursorHandleLeft = cursorXPx != null ? cursorXPx - 6 : null;
  const cursorHandleRight = cursorXPx != null ? cursorXPx + 6 : null;
  const overlapsCursorHandle = (_marker, left, right) => {
    if (cursorHandleLeft == null || cursorHandleRight == null) return false;
    return left < cursorHandleRight + 2 && right > cursorHandleLeft - 2;
  };

  // First pass: place each marker's glyph at its exact x anchor, staggering to glyphRow=1 (top: 16px)
  // whenever narrow zoom (e.g. 0.5x) or the top-lane cursor handle would otherwise collide with the glyph.
  const glyphMeta = markers.map(marker => {
    const isSnapped = Boolean(
      snapped && marker.points.some(point => point.kind === snapped.kind && point.inputAtMs === snapped.inputAtMs)
    );
    const glyphCount = cnHandoffMarkerKinds(marker).length;
    const baseGlyphWidth = glyphCount * 10 + Math.max(0, glyphCount - 1) * 2 + (glyphCount > 1 ? 4 : 1);
    const glyphWidth = isSnapped ? Math.ceil(baseGlyphWidth * 1.25) : baseGlyphWidth;
    const glyphHalf = Math.ceil(glyphWidth / 2);
    const nearLeft = marker.xPx < glyphHalf + 2;
    const glyphLeft = nearLeft ? 1 : marker.xPx - glyphHalf;
    const glyphRight = glyphLeft + glyphWidth;
    const hitsCursorHandle = overlapsCursorHandle(marker, glyphLeft, glyphRight);
    let glyphRow = 0;
    if (
      hitsCursorHandle ||
      (canUseSecondRow && overlapsAny(glyphOccupied[0], glyphLeft, glyphRight, 2))
    ) {
      glyphRow = 1;
    }
    glyphOccupied[glyphRow].push([glyphLeft, glyphRight]);
    rowOccupied[glyphRow].push([glyphLeft, glyphRight]);
    return {
      isSnapped,
      glyphWidth,
      glyphHalf,
      nearLeft,
      glyphLeft,
      glyphRight,
      glyphRow,
      glyphStyle: glyphRow > 0 ? { top: `${3 + glyphRow * 13}px` } : {},
      stemStyle: glyphRow > 0 ? { top: `${12 + glyphRow * 13}px` } : {},
    };
  });

  let alignPillLeftOffsetPx = 4;
  if (isTopLane && alignPill && Number.isFinite(alignPill.xPx) && alignPill.text) {
    const pillW = estimateCnHandoffLabelWidthPx(alignPill.text, { mono: true }) + 8;
    if (!alignPill.nearRight) {
      for (const [gLeft, gRight] of glyphOccupied[0]) {
        if (gLeft <= alignPill.xPx + alignPillLeftOffsetPx + 2 && gRight + 4 > alignPill.xPx + alignPillLeftOffsetPx) {
          alignPillLeftOffsetPx = Math.max(alignPillLeftOffsetPx, Math.ceil(gRight + 4 - alignPill.xPx));
        }
      }
    }
    const pillLeft = alignPill.nearRight ? alignPill.xPx - 4 - pillW : alignPill.xPx + alignPillLeftOffsetPx;
    rowOccupied[0].push([pillLeft, pillLeft + pillW]);
  }

  const fits = (rowIdx, left, right) =>
    !rowOccupied[rowIdx].some(([a, b]) => left < b + 4 && right > a - 4);
  const layouts = [];
  for (let markerIdx = 0; markerIdx < markers.length; markerIdx += 1) {
    const marker = markers[markerIdx];
    const label = formatCnHandoffMarkerSummary(marker);
    const { isSnapped, glyphWidth, glyphHalf, nearLeft, glyphRight, glyphRow, glyphStyle, stemStyle } = glyphMeta[markerIdx];
    if (isSnapped) {
      layouts.push({ hideTag: true, row: 0, glyphRow, nearLeft, label, glyphStyle, stemStyle, tagStyle: {} });
      continue;
    }
    const tagW = estimateCnHandoffLabelWidthPx(label);
    const gap = nearLeft ? Math.ceil(glyphWidth + 4) : glyphHalf + 4;
    const maxTrackX = Math.max(trackWidth, marker.xPx + tagW + gap + 4);
    const rightLeft = Math.max(marker.xPx + gap, glyphRight + 4);
    const leftLeft = marker.xPx - gap - tagW;
    let chosenRow = 0;
    let chosenLeft = null;
    if (rightLeft + tagW <= maxTrackX - 2 && fits(0, rightLeft, rightLeft + tagW)) {
      chosenRow = 0;
      chosenLeft = rightLeft;
    } else if (leftLeft >= 2 && fits(0, leftLeft, leftLeft + tagW)) {
      chosenRow = 0;
      chosenLeft = leftLeft;
    } else if (canUseSecondRow && rightLeft + tagW <= maxTrackX - 2 && fits(1, rightLeft, rightLeft + tagW)) {
      chosenRow = 1;
      chosenLeft = rightLeft;
    } else if (canUseSecondRow && leftLeft >= 2 && fits(1, leftLeft, leftLeft + tagW)) {
      chosenRow = 1;
      chosenLeft = leftLeft;
    } else {
      chosenRow = canUseSecondRow ? 1 : 0;
      const blockers = rowOccupied[chosenRow];
      const afterRight = blockers.length ? Math.max(...blockers.map(([, b]) => b)) + 6 : rightLeft;
      chosenLeft = afterRight + tagW <= maxTrackX - 2
        ? afterRight
        : Math.max(2, (blockers.length ? Math.min(...blockers.map(([a]) => a)) - tagW - 6 : leftLeft));
    }
    rowOccupied[chosenRow].push([chosenLeft, chosenLeft + tagW]);
    const topPx = chosenRow === 1 ? 18 : 1;
    const leftOffsetPx = Math.round(chosenLeft - marker.xPx);
    layouts.push({
      hideTag: false,
      row: chosenRow,
      glyphRow,
      nearLeft,
      label,
      glyphStyle,
      stemStyle,
      tagStyle: {
        top: `${topPx}px`,
        left: `${leftOffsetPx}px`,
        right: 'auto',
      },
    });
  }
  return {
    layouts,
    alignPillLeftOffsetPx,
    topBandOccupiedPx: [...rowOccupied[0], ...glyphOccupied[0]],
  };
}
const activeCnHandoffOverlay = computed(() => {
  if (!props.planningMode || !props.durationMs) return null;
  const state = dragState.value;
  if (state?.moved && !state.outOfBounds) {
    const trackWidth = state.laneWidth || timelineTrackWidthPx.value;
    if (!trackWidth) return null;
    const referenceMs = state.rawPrimaryStartMs ?? ((state.primaryInitialStartMs ?? 0) + (state.currentOffsetMs ?? 0));
    const { guide, ruler } = computeDragHandoffRuler(state, trackWidth, referenceMs);
    if (!ruler || (!ruler.markers.length && !ruler.frameHints.length)) return null;
    const laneId = state.targetLaneId || state.initialLaneId;
    const snapped = state.handoffSnap ?? null;
    const align = cnActionDragAlign.value;
    const alignPill = align
      ? {
          xPx: (align.startMs / props.durationMs) * trackWidth,
          text: align.pillText,
          nearRight: align.nearRight,
        }
      : null;
    const { layouts: markerLayouts, alignPillLeftOffsetPx, topBandOccupiedPx } = computeCnHandoffMarkerLayouts({
      markers: ruler.markers,
      laneId,
      trackWidth,
      snapped,
      alignPill,
    });
    return {
      source: 'move',
      laneId,
      trackWidth,
      guide,
      ruler,
      markerLayouts,
      alignPillLeftOffsetPx,
      topBandOccupiedPx,
      snapped,
      altDisabled: Boolean(state.altKey),
    };
  }
  const libDrag = cnLibraryDrag.value;
  if (libDrag?.targetLaneId && (libDrag.handoffGuide || libDrag.handoffExtraPoints?.length)) {
    const trackWidth = timelineTrackWidthPx.value || viewportClientWidth.value;
    if (!trackWidth) return null;
    const ruler = sanitizeCnHandoffRuler(
      projectCnHandoffRuler({
        guide: libDrag.handoffGuide ?? null,
        staticHints: props.cnStaticHandoffHints,
        extraPoints: libDrag.handoffExtraPoints ?? [],
        timeToPx: ms => (ms / props.durationMs) * trackWidth,
        minimumGapPx: 12,
      }),
      libDrag.handoffGuide ?? null,
    );
    if (!ruler.markers.length && !ruler.frameHints.length) return null;
    const snapped = libDrag.handoffSnap ?? null;
    const alignText = snapped
      ? formatCnHandoffSnapBanner(snapped)
      : `${(libDrag.startMs / 1000).toFixed(2)}s`;
    const alignPill = {
      xPx: (libDrag.startMs / props.durationMs) * trackWidth,
      text: alignText,
      nearRight: cnDropTimeNearRight.value,
    };
    const { layouts: markerLayouts, alignPillLeftOffsetPx, topBandOccupiedPx } = computeCnHandoffMarkerLayouts({
      markers: ruler.markers,
      laneId: libDrag.targetLaneId,
      trackWidth,
      snapped,
      alignPill,
    });
    return {
      source: 'library',
      laneId: libDrag.targetLaneId,
      trackWidth,
      guide: libDrag.handoffGuide,
      ruler,
      markerLayouts,
      alignPillLeftOffsetPx,
      topBandOccupiedPx,
      snapped,
      altDisabled: Boolean(libDrag.altKey),
    };
  }
  return null;
});
const activeCnHandoffState = computed(() => {
  const state = dragState.value;
  if (state?.moved && !state.outOfBounds) {
    return classifyCnHandoffState(state.handoffGuide ?? null, state.handoffSnap ?? null);
  }
  const libDrag = cnLibraryDrag.value;
  if (libDrag?.targetLaneId) {
    return classifyCnHandoffState(libDrag.handoffGuide ?? null, libDrag.handoffSnap ?? null);
  }
  return { state: '', label: '', badgeText: '', bannerText: '' };
});
const cnLibraryAlignPillStyle = computed(() => {
  const overlay = activeCnHandoffOverlay.value;
  if (!overlay || overlay.source !== 'library' || cnDropTimeNearRight.value || overlay.alignPillLeftOffsetPx <= 4) {
    return undefined;
  }
  return { left: `${overlay.alignPillLeftOffsetPx}px` };
});
const cnActionDragAlignPillStyle = computed(() => {
  const overlay = activeCnHandoffOverlay.value;
  const align = cnActionDragAlign.value;
  if (!overlay || overlay.source !== 'move' || align?.nearRight || overlay.alignPillLeftOffsetPx <= 4) {
    return undefined;
  }
  return { left: `${overlay.alignPillLeftOffsetPx}px` };
});
const cnKillMarker = computed(() => {
  if (!props.planningMode || !props.durationMs) return null;
  const lethal = props.firstLethal;
  const elapsedMs = Number(lethal?.elapsedMs);
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs > props.durationMs) return null;
  const leftPercent = clampPercent((elapsedMs / props.durationMs) * 100);
  const campaignMs = Number(lethal?.campaignMs);
  const hasCampaign = Number.isFinite(campaignMs);
  const displayMs = props.clockBasis === 'campaign' && hasCampaign ? campaignMs : elapsedMs;
  const badgeText = `击杀 ${(displayMs / 1000).toFixed(2)}s`;
  const titleParts = [`击杀时间（真实经过）：${(elapsedMs / 1000).toFixed(3)}s`];
  if (hasCampaign) {
    titleParts.push(`击杀时间（副本表显/扣停表）：${(campaignMs / 1000).toFixed(3)}s`);
  }
  const trackWidth = Math.max(1, timelineTrackWidthPx.value || viewportClientWidth.value || 1000);
  const killX = (elapsedMs / props.durationMs) * trackWidth;
  const cursorX = (timelineCursor.value.timeMs / props.durationMs) * trackWidth;
  const badgeGapPx = 4;
  const badgeWidthPx = Math.max(66, estimateCnHandoffLabelWidthPx(badgeText, { mono: true }) + 4);
  const cursorHalfZonePx = 11;
  const rightMin = killX + badgeGapPx;
  const rightMax = rightMin + badgeWidthPx;
  const leftMax = killX - badgeGapPx;
  const leftMin = leftMax - badgeWidthPx;
  const fitsRight = rightMax <= trackWidth - 2;
  const fitsLeft = leftMin >= 2;
  const overlapsCursor = (minX, maxX) =>
    maxX >= cursorX - cursorHalfZonePx && minX <= cursorX + cursorHalfZonePx;
  const nearRight = elapsedMs / props.durationMs > 0.82 || (!fitsRight && fitsLeft);
  const defaultSide = nearRight && fitsLeft ? 'left' : 'right';
  const defaultOverlaps =
    defaultSide === 'left'
      ? overlapsCursor(leftMin, leftMax)
      : overlapsCursor(rightMin, rightMax);
  let badgeSide = defaultSide;
  let badgeDropRow = false;
  let badgeAvoided = 'none';
  if (defaultOverlaps) {
    const flippedSide = defaultSide === 'left' ? 'right' : 'left';
    const flippedFits = flippedSide === 'left' ? fitsLeft : fitsRight;
    const flippedOverlaps =
      flippedSide === 'left'
        ? overlapsCursor(leftMin, leftMax)
        : overlapsCursor(rightMin, rightMax);
    if (flippedFits && !flippedOverlaps) {
      badgeSide = flippedSide;
      badgeAvoided = 'flip';
    } else {
      badgeDropRow = true;
      badgeAvoided = 'drop';
    }
  }
  return {
    elapsedMs,
    campaignMs: hasCampaign ? campaignMs : null,
    displayMs,
    leftPercent,
    nearRight: badgeSide === 'left',
    badgeSide,
    badgeDropRow,
    badgeAvoided,
    badgeText,
    title: titleParts.join(' · '),
  };
});
function isCnHandoffMarkerSnapped(marker) {
  const snapped = activeCnHandoffOverlay.value?.snapped;
  if (!snapped || !marker?.points?.length) return false;
  return marker.points.some(point => point.kind === snapped.kind && point.inputAtMs === snapped.inputAtMs);
}
const cnActionDragAlign = computed(() => {
  const state = dragState.value;
  if (!props.planningMode || !state?.moved || state.outOfBounds || !props.durationMs) return null;
  const startMs = Math.max(0, (state.primaryInitialStartMs ?? 0) + (state.currentOffsetMs ?? 0));
  const snapped = state.handoffSnap ?? null;
  const pillText = snapped
    ? formatCnHandoffSnapBanner(snapped)
    : `${(startMs / 1000).toFixed(2)}s${state.altKey ? ' · Alt' : ''}`;
  return {
    startMs,
    snapped,
    pillText,
    nearRight: props.durationMs > 0 && startMs / props.durationMs > 0.78,
  };
});
const cnActionDragOrigin = computed(() => {
  const state = dragState.value;
  if (!props.planningMode || !state?.moved || !props.durationMs) return null;
  const action = actionsById.value.get(state.actionId);
  if (!action || isSwitchEventAction(action)) return null;
  const lane = timelineLanes.value.find(item => item.id === state.initialLaneId);
  if (!lane) return null;
  const left = clampPercent((state.primaryInitialStartMs / props.durationMs) * 100);
  const width = getTimelineActionWidthPercent(action, left);
  const hasVisibleDuration = resolveTimelineActionDisplayDurationMs(action) > 0;
  const endClamped = hasVisibleDuration && isCnCompactActionEndClamped(left);
  return {
    laneId: lane.id,
    style: {
      ...(endClamped ? { left: 'auto', right: '0px' } : { left: `calc(${left}% + 1px)` }),
      width: `calc(${Math.max(0.4, width)}% - 1px)`,
      ...(props.compactPlanning && hasVisibleDuration
        ? { minWidth: `${CN_COMPACT_ACTION_MIN_WIDTH_PX - 1}px` }
        : {}),
      top: `${getTimelineActionTop(lane, 0)}px`,
      height: `${cnActionHeightPx(lane)}px`,
    },
  };
});
const cnActionDragGhost = computed(() => {
  const state = dragState.value;
  if (!props.planningMode || !state?.moved) return null;
  const action =
    displayedActions.value.find(item => item.id === state.actionId) ??
    actionsById.value.get(state.actionId);
  if (!action) return null;
  const startMs = Math.max(0, (state.primaryInitialStartMs ?? 0) + (state.currentOffsetMs ?? 0));
  const frame = Math.round((startMs / 1000) * 60);
  const vw = typeof window !== 'undefined' ? window.innerWidth || 1440 : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
  const cardWidth = 224;
  const cardHeight = 52;
  let x = (Number(state.lastClientX) || 0) + 14;
  let y = (Number(state.lastClientY) || 0) - 24;
  const activeLaneEl = laneRowRefs.get(state.targetLaneId || state.initialLaneId);
  const activeLaneTop = activeLaneEl?.getBoundingClientRect?.()?.top;
  if (!state.outOfBounds && Number.isFinite(activeLaneTop) && activeLaneTop > 0) {
    // Keep floating drag ghost below the 0..34px handoff label & snap capsule band.
    y = Math.max(y, activeLaneTop + 36);
  }
  if (x + cardWidth > vw - 10) x = Math.max(10, (Number(state.lastClientX) || 0) - cardWidth - 14);
  if (y < 10) y = (Number(state.lastClientY) || 0) + 18;
  else if (y + cardHeight > vh - 10) y = Math.max(10, vh - cardHeight - 10);
  const lane = timelineLanes.value.find(item => item.id === state.initialLaneId);
  const accentVar = lane ? cnLaneColorVar(lane) : '--slot-a';
  const snapped = state.handoffSnap ?? null;
  const handoffStateInfo = state.outOfBounds
    ? { state: '', bannerText: '' }
    : classifyCnHandoffState(state.handoffGuide ?? null, snapped);
  const confirmedDisplay = state.actionIds.length === 1 ? (action.display ?? null) : null;
  const confirmedBadge = confirmedDisplay?.badge ?? null;
  return {
    theme: state.theme || 'light',
    formBadge: confirmedBadge,
    formBadgeTone: confirmedDisplay?.variantKey === 'special-heavy' ? 'outlined' : 'solid',
    label: state.actionIds.length > 1
      ? `${action.timelineName || action.name} 等 ${state.actionIds.length} 项`
      : (confirmedDisplay?.variantName || action.timelineName || action.name || '动作'),
    timeText: `${(startMs / 1000).toFixed(2)}s · ${frame}F`,
    snapKind: state.outOfBounds ? '' : (snapped?.kind || ''),
    handoffState: handoffStateInfo.state || '',
    snapText: state.outOfBounds ? '' : (handoffStateInfo.bannerText || ''),
    outOfBounds: Boolean(state.outOfBounds),
    altDisabled: Boolean(state.altKey),
    style: {
      transform: `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`,
      '--ghost-accent': `var(${accentVar})`,
    },
  };
});
const resizingActionId = computed(() => resizeState.value?.actionId ?? null);
const selectedActionIdSet = computed(
  () => new Set(props.selectedActionIds ?? [])
);
const actionRelationLayoutByActionId = computed(() => {
  const layoutByActionId = new Map();
  let laneTop = 0;
  for (const lane of timelineLanes.value) {
    for (const action of lane.actions) {
      const previewOffsetMs = !props.planningMode && isDraggingAction(action.id)
        ? (dragState.value?.currentOffsetMs ?? 0)
        : 0;
      const startPercent = clampPercent(
        ((action.startMs + previewOffsetMs) / props.durationMs) * 100
      );
      const widthPercent = getTimelineActionWidthPercent(action, startPercent);
      layoutByActionId.set(action.id, {
        startX: startPercent,
        endX: clampPercent(startPercent + widthPercent),
        y:
          laneTop +
          getTimelineActionTop(lane, action.timelineSlot) +
          TIMELINE_ACTION_HEIGHT_PX / 2,
      });
    }
    laneTop += getTimelineLaneHeight(lane) + TIMELINE_LANE_GAP_PX;
  }
  return layoutByActionId;
});
const effectRelationLayoutByInstanceKey = computed(() => {
  const layoutByInstanceKey = new Map();
  let laneTop = 0;
  for (const lane of timelineLanes.value) {
    for (const interval of lane.effectIntervals) {
      const layout = {
        interval,
        startX: timeToTimelinePercent(interval.startMs),
        endX: timeToTimelinePercent(interval.endMs),
        y:
          laneTop +
          getTimelineEffectTop(lane) +
          Math.max(0, Number(interval.timelineSlot) || 0) *
            (TIMELINE_EFFECT_INTERVAL_HEIGHT_PX +
              TIMELINE_EFFECT_INTERVAL_GAP_PX) +
          TIMELINE_EFFECT_INTERVAL_HEIGHT_PX / 2,
      };
      const layouts = layoutByInstanceKey.get(interval.instanceKey) ?? [];
      layouts.push(layout);
      layoutByInstanceKey.set(interval.instanceKey, layouts);
    }
    laneTop += getTimelineLaneHeight(lane) + TIMELINE_LANE_GAP_PX;
  }
  return layoutByInstanceKey;
});
const actionRelationLayerHeight = computed(() =>
  Math.max(
    1,
    timelineLanes.value.reduce(
      (height, lane, index) =>
        height +
        getTimelineLaneHeight(lane) +
        (index > 0 ? TIMELINE_LANE_GAP_PX : 0),
      0
    )
  )
);
const actionRelationViewBox = computed(
  () => `0 0 100 ${actionRelationLayerHeight.value}`
);
const actionRelationGeometry = computed(() => {
  return (props.actionEffectRelationGraph?.edges ?? []).flatMap(relation => {
    const source = resolveRelationEndpointLayout(
      relation.sourceEndpoint,
      relation
    );
    const target = resolveRelationEndpointLayout(
      relation.targetEndpoint,
      relation
    );
    if (!source || !target) return [];
    const sourceX = source.x;
    const sourceY = source.y;
    const targetX = target.x;
    const targetY = target.y;
    const horizontalDistance = Math.abs(targetX - sourceX);
    const controlDistance = Math.max(4, horizontalDistance * 0.45);
    const direction = targetX >= sourceX ? 1 : -1;
    const path = [
      `M ${sourceX} ${sourceY}`,
      `C ${sourceX + controlDistance * direction} ${sourceY}`,
      `${targetX - controlDistance * direction} ${targetY}`,
      `${targetX} ${targetY}`,
    ].join(' ');
    return [
      {
        ...relation,
        id: relation.edgeId ?? relation.id,
        path,
        targetX,
        targetY,
        title: formatTimelineRelationTitle(relation),
      },
    ];
  });
});

function resolveRelationEndpointLayout(endpoint, relation) {
  if (endpoint?.endpointKind === 'action') {
    const layout = actionRelationLayoutByActionId.value.get(endpoint.actionId);
    if (!layout) return null;
    return {
      x: endpoint.anchor === 'end' ? layout.endX : layout.startX,
      y: layout.y,
    };
  }
  if (endpoint?.endpointKind !== 'effect') return null;
  const layouts =
    effectRelationLayoutByInstanceKey.value.get(endpoint.instanceKey) ?? [];
  const runtimeLayout = relation.runtimeEventId
    ? layouts.find(layout =>
        layout.interval.lifecycleEventIds?.includes(relation.runtimeEventId)
      )
    : null;
  const relationTimeMs = Number(relation.targetTimeMs ?? relation.sourceTimeMs);
  const timeLayout = Number.isFinite(relationTimeMs)
    ? layouts.find(
        layout =>
          relationTimeMs >= Number(layout.interval.startMs) &&
          relationTimeMs <= Number(layout.interval.endMs)
      )
    : null;
  const layout = runtimeLayout ?? timeLayout ?? layouts[0];
  if (!layout) return null;
  return {
    x: Number.isFinite(relationTimeMs)
      ? timeToTimelinePercent(relationTimeMs)
      : layout.startX,
    y: layout.y,
  };
}

function timeToTimelinePercent(timeMs) {
  return clampPercent(((Number(timeMs) || 0) / props.durationMs) * 100);
}

function formatTimelineRelationTitle(relation) {
  if (relation.kind === 'sequence') {
    return `后续关系 · ${formatSignedFrameGap(relation.gapMs)}`;
  }
  return `${relation.effectName || relation.effectId} · ${relation.status}`;
}
const boxSelectionStyle = computed(() => {
  const state = boxSelectionState.value;
  return state
    ? {
        left: `${state.left}px`,
        top: `${state.top}px`,
        width: `${state.width}px`,
        height: `${state.height}px`,
      }
    : {};
});
const cycleSectionHighlightStyle = computed(() => {
  const section = props.selectedCycleSection;
  if (!section || props.durationMs <= 0) {
    return {};
  }
  const left = clampPercent((section.startMs / props.durationMs) * 100);
  const right = clampPercent((section.endMs / props.durationMs) * 100);
  return {
    left: `${left}%`,
    width: `${Math.max(0, right - left)}%`,
  };
});
const timelineTrackWidthPx = computed(() =>
  (props.durationMs / 1000) * WORKBENCH_TIMELINE_BASE_PIXELS_PER_SECOND * timelineZoom.value
);
const hasHorizontalOverflow = computed(() =>
  viewportClientWidth.value > 0
    ? timelineTrackWidthPx.value > viewportClientWidth.value + 1
    : timelineTrackWidthPx.value > 0
);
const timelineTrackStyle = computed(() => ({
  width: `${timelineTrackWidthPx.value}px`,
  minWidth: props.planningMode?'0':'100%',
  ...(props.compactPlanning ? { '--timeline-grid-step': `${ticks.value[1]?.leftPercent || 100}%` } : {}),
}));
const actionsById = computed(
  () => new Map(props.actions.map(action => [action.id, action]))
);
const runtimeStatePointContextByDeltaId = computed(
  () =>
    new Map(
      props.runtimeStatePointContexts
        .filter(context => context?.row?.sourceDeltaId)
        .map(context => [context.row.sourceDeltaId, context])
    )
);
const readinessByActionId = computed(
  () =>
    new Map(
      (props.actionReadinessTimeline?.actions ?? []).map(action => [
        action.actionId,
        action,
      ])
    )
);
const actorLaneIds = computed(
  () => new Set(props.actors.map(actor => actor.id))
);
const kiboLaneIdByActorId = computed(
  () =>
    new Map(
      (props.timelineTopology?.actorGroups ?? []).map(group => [
        group.actorId,
        group.kiboLane?.laneId,
      ])
    )
);
const flowSelection = computed(
  () => props.flowModel?.mainFlowSelection ?? null
);
const runtimeReviewContextView = computed(
  () =>
    props.flowModel?.runtimeReviewContextView ??
    createWorkbenchRuntimeReviewContextView({
      flowModel: props.flowModel,
      selectedStateCurvePointId: props.selectedStateCurvePointId,
    })
);
const flowSelectedActionId = computed(
  () => flowSelection.value?.selectedActionId ?? props.selectedActionId
);
const flowSelectedStateCurvePointId = computed(
  () => runtimeReviewContextView.value.selectedStatePointId
);
const flowRuntimeFocusSource = computed(
  () => runtimeReviewContextView.value.source || props.runtimeFocusSource
);
const overlapActionIds = computed(
  () => new Set(props.timelineDiagnostics?.overlapActionIds ?? [])
);
const selectedBatchId = computed(() => {
  const selectedAction = actionsById.value.get(flowSelectedActionId.value);
  return selectedAction?.generationBatch?.batchId ?? null;
});
const timelineLanes = computed(() => {
  const actorGroups = createTimelineActorGroups();
  const actorLanes = actorGroups.map(group => group.actionLane);
  const lanesById = new Map(actorLanes.map(lane => [lane.id, lane]));
  const enemyEffectIntervals = props.effectIntervals.filter(
    interval => interval.targetKind === 'enemy'
  );
  const enemyGroup = createTimelineEnemyGroup(enemyEffectIntervals);
  const tuningMarkLanes = createTimelineTuningMarkLanes();
  const enemyLane = enemyGroup.eventLane;
  const systemLane = createEmptyTimelineLane({
    id: 'system',
    kind: 'system-event',
    type: 'system',
    name: '系统',
    detail: '系统事件',
    editable: false,
  });
  const allLanes = props.planningMode
    ? [
        ...actorGroups.flatMap(group => [
          group.actionLane,
          ...(props.planningReview && group.energyCurveLane?.curve.observed ? [group.energyCurveLane] : []),
          ...(group.actorHpCurveLane ? [group.actorHpCurveLane] : []),
          ...(props.timelineTopology ? [group.kiboLane] : []),
          ...(props.planningReview && group.kiboEnergyCurveLane?.curve.observed ? [group.kiboEnergyCurveLane] : []),
        ]),
        ...(props.planningReview ? [
          enemyLane,
          ...[enemyGroup.hpCurveLane, enemyGroup.toughnessCurveLane].filter(lane => lane.curve.observed),
          systemLane,
        ] : []),
      ]
    : [
    ...tuningMarkLanes,
    ...actorGroups.flatMap(group => [
      group.actionLane,
      ...group.specialResourceLanes,
      group.energyCurveLane,
      group.kiboLane,
      group.kiboEnergyCurveLane,
    ]),
    enemyGroup.eventLane,
    enemyGroup.hpCurveLane,
    enemyGroup.toughnessCurveLane,
    systemLane,
  ];
  const allLanesById = new Map(allLanes.map(lane => [lane.id, lane]));
  const defaultMetaByReviewId = new Map();
  const defaultMetaByHitKey = new Map();
  for (const hit of props.cnDefaultHits ?? []) {
    if (!hit) continue;
    if (hit.reviewId) defaultMetaByReviewId.set(hit.reviewId, hit);
    if (hit.hitKey) defaultMetaByHitKey.set(hit.hitKey, hit);
  }
  const actionHitOrdinalMap = buildCnActionHitOrdinalMap(props.cnDefaultHits ?? []);
  const reviewHitsByLane = new Map();
  if (props.planningReview) {
    const rawReviewEntries = [];
    for (const hit of props.planningReview.hits ?? []) {
      const laneId = hit.ownerKind === 'kibo' ? kiboLaneIdByActorId.value.get(hit.actorId) : hit.actorId;
      const lane = allLanesById.get(laneId) ?? enemyLane;
      const strippedKey = typeof hit.id === 'string' && hit.id.startsWith('hit:')
        ? hit.id.replace(/^hit:\d+:/, '')
        : null;
      const meta = defaultMetaByReviewId.get(hit.id) ?? (strippedKey ? defaultMetaByHitKey.get(strippedKey) : null);
      rawReviewEntries.push({
        lane,
        entry: {
          id: hit.id,
          reviewId: hit.id,
          hitKey: meta?.hitKey ?? strippedKey ?? hit.id,
          snapshotIndex: meta?.snapshotIndex ?? null,
          targetId: meta?.targetId ?? null,
          targetName: meta?.targetName ?? '',
          selection: meta?.selection ?? null,
          timeMs: Number(hit.timeMs) || 0,
          damage: meta?.damage ?? null,
          critical: Boolean(meta?.critical),
          isHighDamage: Boolean(meta?.isHighDamage),
          actionId: meta?.actionId ?? null,
          actionHitOrdinal: meta?.actionHitOrdinal ?? null,
          ownerName: meta?.ownerName ?? '',
          skillName: meta?.skillName ?? '',
          hitLabel: meta?.hitLabel ?? null,
          recordedEvent: Boolean(hit.kind && hit.kind !== 'hit'),
        },
      });
    }
    const effectiveOrdinalMap = props.cnDefaultHits?.length
      ? actionHitOrdinalMap
      : buildCnActionHitOrdinalMap(rawReviewEntries.map(row => row.entry));
    for (const { lane, entry } of rawReviewEntries) {
      entry.actionHitOrdinal = resolveCnActionHitOrdinal(entry, effectiveOrdinalMap);
      const list = reviewHitsByLane.get(lane) ?? [];
      list.push(entry);
      reviewHitsByLane.set(lane, list);
    }
    for (const [lane, rawList] of reviewHitsByLane) {
      if (props.planningReview.captured) {
        const byTime = new Map();
        for (const item of rawList) {
          const group = byTime.get(item.timeMs) ?? { timeMs: item.timeMs, ids: [], reviewIds: [] };
          group.ids.push(item.id);
          group.reviewIds.push(item.id);
          if (item.recordedEvent) group.recordedEvent = true;
          byTime.set(item.timeMs, group);
        }
        lane.reviewHits = groupRecordedReviewHits([...byTime.values()]);
      } else {
        lane.reviewHits = clusterTimelineHitMarkers(rawList, {
          clusterGapMs: props.compactPlanning ? 10 : 0,
          preserveReviewIdInIds: true,
        });
      }
    }
  } else if (props.compactPlanning && Array.isArray(props.cnDefaultHits) && props.cnDefaultHits.length) {
    for (const hit of props.cnDefaultHits) {
      if (!hit) continue;
      let lane = null;
      if (hit.ownerKind === 'kibo') {
        const kiboLane = allLanesById.get(kiboLaneIdByActorId.value.get(hit.actorId));
        lane = kiboLane && kiboLane.identity?.kiboId ? kiboLane : allLanesById.get(hit.actorId);
      } else {
        lane = allLanesById.get(hit.actorId);
      }
      if (!lane) continue;
      const list = reviewHitsByLane.get(lane) ?? [];
      list.push({
        id: hit.hitKey,
        reviewId: hit.reviewId ?? null,
        hitKey: hit.hitKey,
        snapshotIndex: hit.snapshotIndex ?? null,
        targetId: hit.targetId ?? null,
        targetName: hit.targetName ?? '',
        selection: hit.selection ?? null,
        timeMs: Number(hit.timeMs) || 0,
        damage: hit.damage != null && Number.isFinite(Number(hit.damage)) ? Number(hit.damage) : null,
        critical: Boolean(hit.critical),
        isHighDamage: Boolean(hit.isHighDamage),
        actionId: hit.actionId ?? null,
        actorId: hit.actorId ?? null,
        actionHitOrdinal: resolveCnActionHitOrdinal(hit, actionHitOrdinalMap),
        ownerName: hit.ownerName ?? '',
        skillName: hit.skillName ?? '',
        hitLabel: hit.hitLabel ?? null,
        editFastMarker: Boolean(hit.editFastMarker),
        markerOrdinal: hit.markerOrdinal ?? null,
        sameTimeOrdinal: hit.sameTimeOrdinal ?? null,
        recordedEvent: false,
      });
      reviewHitsByLane.set(lane, list);
    }
    for (const [lane, rawList] of reviewHitsByLane) {
      lane.reviewHits = clusterTimelineHitMarkers(rawList, { clusterGapMs: 10 });
    }
  }

  displayedActions.value.forEach(action => {
    const lane =
      action.type === 'enemyEvent'
        ? enemyLane
        : (allLanesById.get(resolveActionLaneId(action)) ?? systemLane);
    lane.actions.push(action);
  });

  props.effectIntervals
    .filter(interval => interval.targetKind !== 'enemy')
    .forEach(interval => {
      const lane =
        interval.targetKind === 'actor'
          ? lanesById.get(interval.targetId)
          : interval.targetKind === 'kibo' && interval.reviewId
            ? allLanesById.get(kiboLaneIdByActorId.value.get(interval.targetId))
            : null;
      (lane ?? systemLane).effectIntervals.push(interval);
    });

  allLanes.forEach(lane => {
    const layout = createTimelineActionLayout(lane.actions);
    lane.actions = layout.actions;
    lane.actionSlotCount = layout.slotCount;
    const effectLayout = createTimelineEffectLayout(lane.effectIntervals);
    lane.effectIntervals = effectLayout.intervals;
    lane.effectSlotCount = effectLayout.slotCount;
  });

  (props.actionReadinessTimeline?.cooldownWindows ?? []).forEach(window => {
    const laneId =
      window.ownerKind === 'kibo'
        ? kiboLaneIdByActorId.value.get(window.actorId)
        : window.actorId;
    const lane = allLanesById.get(laneId);
    const action = lane?.actions.find(item => item.id === window.actionId);
    if (!lane || !action && !window.reviewId) {
      return;
    }
    lane.cooldownWindows.push({
      ...window,
    });
  });

  allLanes.forEach(lane => {
    const cooldownLayout = createTimelineCooldownLayout(lane.cooldownWindows);
    lane.cooldownWindows = cooldownLayout.windows;
    lane.cooldownSlotCount = cooldownLayout.slotCount;
  });

  const visibleLanes = allLanes.filter(lane => lane !== systemLane &&
    (!props.planningReview || lane !== enemyLane || lane.effectIntervals.length || lane.reviewHits.length || lane.actions.length));
  return systemLane.actions.length > 0 || systemLane.effectIntervals.length > 0
    ? [...visibleLanes, systemLane]
    : visibleLanes;
});

function createTimelineActorGroups() {
  const topologyGroups = props.timelineTopology?.actorGroups ?? [];
  const slots = props.planningMode && props.timelineTopology?.teamSlots;
  return (slots || props.actors).map((entry, index) => {
    const actor = slots ? props.actors.find(item => item.characterId === entry.characterId) : entry;
    if (!actor) {
      const identity = { slotId: entry.slotId, slotIndex: index, characterId: null, initial: '+' };
      return {
        actionLane: createEmptyTimelineLane({ id: `empty-${entry.slotId}`, kind: 'actor-action', type: 'actor',
          name: `角色位 ${index + 1}`, editable: false, identity }),
        kiboLane: createEmptyTimelineLane({ id: `kibo-empty-${entry.slotId}`, kind: 'actor-kibo', type: 'kibo',
          name: '奇波', editable: false, identity }),
      };
    }
    const character = props.characters.find(
      item => Number(item.id) === Number(actor.characterId)
    );
    const identity = createActorLaneIdentity(actor, character, index, slots ? entry.slotId : undefined);
    const topology = topologyGroups.find(group => group.actorId === actor.id) ??
      topologyGroups[index] ?? {
        actionLane: { laneId: actor.id },
        kiboLane: { laneId: `kibo-fallback-${index + 1}`, kiboId: null },
        energyCurve: { laneId: `energy-${actor.id}`, actorId: actor.id },
        kiboEnergyCurve: {
          laneId: `kibo-energy-team-slot-${index + 1}`,
          slotId: `team-slot-${index + 1}`,
          actorId: actor.id,
          kiboId: null,
        },
      };
    const kibo = props.kibos.find(
      item => Number(item.id) === Number(topology.kiboLane?.kiboId)
    );
    const specialResourceCurves = (
      props.runtimeStateCurves?.resources?.curvesBySpecialResource ?? []
    ).filter(curve => curve.actorId === actor.id);
    const actorHpTrace = props.planningReview?.runtimeStateCurves?.resources?.curvesByActorHp
      ?.find(curve => curve.actorId === actor.id && curve.points.length);
    return {
      actionLane: createEmptyTimelineLane({
        id: topology.actionLane?.laneId ?? actor.id,
        kind: 'actor-action',
        type: 'actor',
        actorId: actor.id,
        name: actor.name,
        detail: '角色动作',
        editable: true,
        identity,
      }),
      specialResourceLanes: specialResourceCurves.map(curve =>
        createEmptyTimelineLane({
          id: `special-resource-${actor.id}-${curve.elementId}`,
          kind: 'actor-special-resource-curve',
          type: 'curve',
          actorId: actor.id,
          name: curve.resourceName,
          detail: actor.name,
          editable: false,
          identity: {
            ...identity,
            kind: 'special-resource',
            characterId: curve.characterId ?? identity.characterId,
            resourceIdentity: curve.resourceIdentity,
            accentColor: identity.accentColor,
          },
          curve: createTimelineStateCurve({
            trackKey: curve.trackKey,
            actorId: actor.id,
            curveKind: 'special-resource',
            resourceIdentity: curve.resourceIdentity,
            resourceName: curve.resourceName,
            color: identity.accentColor,
            fallbackInitialValue: curve.initialValue,
            fallbackMaxValue: curve.maxValue,
          }),
        })
      ),
      kiboLane: createEmptyTimelineLane({
        id: topology.kiboLane?.laneId ?? `kibo-fallback-${index + 1}`,
        kind: 'actor-kibo',
        type: 'kibo',
        actorId: actor.id,
        name: '奇波',
        detail: kibo?.name ?? '未配置',
        editable: !props.planningMode || Boolean(kibo),
        identity: {
          ...identity,
          kiboId: kibo?.id ?? null,
          kiboName: kibo?.name ?? '待绑定奇波',
          kiboIconUrl: (slots && kibo && availableKiboPortrait(kibo.id)) || resolveLoadoutItemIcon('kibo', kibo?.id),
        },
      }),
      energyCurveLane: createEmptyTimelineLane({
        id: topology.energyCurve?.laneId ?? `energy-${actor.id}`,
        kind: 'actor-energy-curve',
        type: 'curve',
        actorId: actor.id,
        name: '角色能量',
        detail: actor.name,
        editable: false,
        identity,
        curve: createTimelineStateCurve({
          trackKey: 'selfEnergyChange',
          actorId: actor.id,
          fallbackInitialValue: actor.initialSp ?? actor.stats?.initialSp ?? 0,
          fallbackMaxValue: actor.stats?.maxSp,
        }),
      }),
      actorHpCurveLane: actorHpTrace ? createEmptyTimelineLane({
        id: `hp-${actor.id}`,
        kind: 'actor-hp-curve',
        type: 'curve',
        actorId: actor.id,
        name: '角色生命',
        detail: actor.name,
        editable: false,
        identity,
        curve: createTimelineStateCurve({ trackKey: 'actorHpDamage', actorId: actor.id, color: '#df8493' }),
      }) : null,
      kiboEnergyCurveLane: createEmptyTimelineLane({
        id:
          topology.kiboEnergyCurve?.laneId ??
          `kibo-energy-team-slot-${index + 1}`,
        kind: 'kibo-energy-curve',
        type: 'curve',
        actorId: actor.id,
        name: '奇波能量',
        detail: kibo?.name ?? `槽位 ${index + 1}`,
        editable: false,
        identity: {
          ...identity,
          kind: 'kibo',
          slotId: topology.kiboEnergyCurve?.slotId ?? `team-slot-${index + 1}`,
          kiboId: kibo?.id ?? null,
          kiboName: kibo?.name ?? '待绑定奇波',
          accentColor: '#70d6b7',
        },
        curve: createTimelineStateCurve({
          trackKey: 'kiboEnergyChange',
          actorId: actor.id,
          slotId: topology.kiboEnergyCurve?.slotId ?? `team-slot-${index + 1}`,
          kiboId: kibo?.id ?? null,
          runtimeCurveEnabled: Boolean(kibo),
          fallbackInitialValue: 0,
          fallbackMaxValue: kibo ? null : 1,
        }),
      }),
    };
  });
}

const kiboPortraitPaths = new Set(Object.keys(import.meta.glob('/public/assets/loadout/tex_icon_pet_*.png')));
function availableKiboPortrait(id) {
  const live=getWorkbenchLiveAssetUrl(`tex_icon_pet_${id}.png`);
  if(live)return live;
  const path = `/assets/loadout/tex_icon_pet_${id}.png`;
  return kiboPortraitPaths.has(`/public${path}`) ? path : '';
}

function createActorLaneIdentity(actor, character, index, slotId = `team-slot-${index + 1}`) {
  const label = actor?.name || character?.name || '角色';
  return {
    kind: 'actor',
    actorId: actor?.id ?? '',
    slotId,
    slotIndex: index,
    characterId: Number(actor?.characterId ?? character?.id),
    label,
    initial: Array.from(label)[0] ?? '角',
    slotLabel: String(index + 1).padStart(2, '0'),
    role: character?.position?.name ?? actor?.role ?? '战斗',
    elementName: character?.element?.name ?? '属性待确认',
    accentColor: character?.element?.color ?? '#79c7b9',
    avatarUrl: resolveCharacterAvatarUrl(actor?.characterId ?? character?.id),
    loadoutSlots: createActorLoadoutSlots(actor),
  };
}

function createActorLoadoutSlots(actor) {
  return LOADOUT_SLOT_DEFINITIONS.map(definition => {
    const selectedId = Number(
      definition.kind === 'equipment'
        ? actor?.loadout?.equipment?.[definition.key]
        : actor?.loadout?.[definition.key]
    );
    const hasSelection = Number.isFinite(selectedId) && selectedId > 0;
    const detail = hasSelection
      ? findLoadoutDetail(definition.kind, selectedId)
      : null;
    return {
      ...definition,
      selectedId: hasSelection ? selectedId : null,
      initial: detail
        ? Array.from(String(detail.name || definition.label))[0]
        : hasSelection
          ? definition.label.slice(0, 1)
          : '+',
      iconUrl: resolveLoadoutDetailIcon(definition.kind, detail),
      title: `${definition.label}：${detail?.name ?? (hasSelection ? '资料载入后显示' : '未装备')}`,
    };
  });
}

function findLoadoutDetail(kind, selectedId) {
  const collection =
    kind === 'kibo'
      ? props.loadoutDetailCatalog?.kibos
      : kind === 'soulessence'
        ? props.loadoutDetailCatalog?.soulessences
        : props.loadoutDetailCatalog?.equipment;
  return (collection ?? []).find(
    item => Number(item.id) === Number(selectedId)
  );
}

function resolveLoadoutItemIcon(kind, selectedId) {
  if(kind==='soulessence'){
    const liveIcon=getWorkbenchLiveSoulessenceIconUrl(selectedId);
    if(liveIcon)return liveIcon;
  }
  return resolveLoadoutDetailIcon(kind, findLoadoutDetail(kind, selectedId));
}

function resolveLoadoutDetailIcon(kind, detail) {
  const icon = kind === 'soulessence' ? detail?.icons?.small : detail?.icon;
  return icon ? getWorkbenchLiveAssetUrl(icon)||`/assets/loadout/${icon}` : '';
}

function resolveCharacterAvatarUrl(characterId) {
  const normalizedId = Number(characterId);
  return Number.isFinite(normalizedId)
    ? getWorkbenchCharacterPortraitUrl(normalizedId,props.cnPlanningSourceSnapshotId)
    : '';
}

function isIdentityLane(lane) {
  return [
    'actor-action',
    'actor-kibo',
    'actor-energy-curve',
    'actor-hp-curve',
    'kibo-energy-curve',
    'enemy-event',
    'enemy-hp-curve',
    'enemy-toughness-curve',
  ].includes(lane?.kind);
}

function isDirectLoadoutLane(lane) {
  return ['actor-action', 'actor-kibo', 'enemy-event'].includes(lane?.kind);
}

function isKeyboardIdentityLane(lane) {
  return (
    isIdentityLane(lane) &&
    !isDirectLoadoutLane(lane) &&
    !isTimelineInitialEnergyEditable(lane)
  );
}

function isActiveIdentityLane(lane) {
  return (
    lane?.kind === 'actor-action' &&
    lane.identity?.characterId != null &&
    Number(lane.identity?.characterId) === Number(props.activeActorCharacterId)
  );
}

function isControlledActorLane(lane) {
  return (
    lane?.kind === 'actor-action' &&
    lane.actorId === controlledActorAtCursor.value?.actorId
  );
}

function controlledIntervalsForLane(lane) {
  if (lane?.kind !== 'actor-action') return [];
  return (props.controlledActorTimeline?.intervals ?? []).filter(
    interval => interval.actorId === lane.actorId
  );
}

function controlledActorIntervalStyle(interval, lane) {
  const startPercent = clampPercent(
    (numberOrZero(interval.startMs) / props.durationMs) * 100
  );
  const endPercent = clampPercent(
    (numberOrZero(interval.endMs) / props.durationMs) * 100
  );
  return {
    left: `${startPercent}%`,
    width: `${Math.max(0, endPercent - startPercent)}%`,
    '--controlled-actor-accent': props.compactPlanning
      ? `var(${cnLaneColorVar(lane)})`
      : (lane?.identity?.accentColor ?? '#79c7b9'),
  };
}

function laneIdentityStyle(lane) {
  return {
    '--lane-accent': props.compactPlanning
      ? `var(${cnLaneColorVar(lane)})`
      : (lane?.identity?.accentColor ?? '#79c7b9'),
  };
}

function handleTimelineLaneLabelClick(lane) {
  if (isDirectLoadoutLane(lane)) return;
  selectTimelineLaneIdentity(lane);
}

function openLaneLoadoutPicker(lane, kind, slot = null) {
  emit('open-loadout-picker', {
    kind,
    slotId: lane.identity?.slotId ?? '',
    slotKey: slot?.key ?? (kind === 'kibo' ? 'kiboId' : ''),
    slotLabel:
      slot?.label ??
      (kind === 'enemy' ? '敌人' : kind === 'character' ? '角色' : '奇波'),
    actorId: lane.identity?.actorId ?? lane.actorId ?? '',
    actorName: lane.identity?.label ?? lane.name ?? '',
    characterId: lane.identity?.characterId ?? null,
    enemyId: lane.identity?.enemyId ?? null,
    selectedId:
      kind === 'character'
        ? lane.identity?.characterId
        : kind === 'enemy'
          ? lane.identity?.enemyId
          : kind === 'kibo'
            ? lane.identity?.kiboId
            : slot?.selectedId,
  });
}

function selectTimelineLaneIdentity(lane, openActionLibrary = false) {
  if (!isIdentityLane(lane)) return;
  const isEnemy = lane.kind.startsWith('enemy-');
  const isKibo =
    lane.kind === 'actor-kibo' || lane.kind === 'kibo-energy-curve';
  emit('select-identity', {
    kind: isEnemy ? 'enemy' : 'actor',
    ...(openActionLibrary ? { openActionLibrary: true } : {}),
    actorId: lane.identity?.actorId ?? lane.actorId ?? '',
    characterId: lane.identity?.characterId ?? '',
    enemyId: lane.identity?.enemyId ?? '',
    kiboId: lane.identity?.kiboId ?? '',
    label: isKibo
      ? (lane.identity?.kiboName ?? lane.detail ?? lane.name)
      : (lane.identity?.label ?? lane.name),
  });
}

function createTimelineEnemyGroup(effectIntervals) {
  const topology = props.timelineTopology?.enemyGroup ?? {};
  const maxHp = numberOrZero(props.enemy?.stats?.maxHp);
  const maxToughness = numberOrZero(
    props.enemy?.toughness?.maxValue ?? props.enemy?.stats?.maxToughness
  );
  const initialToughness = numberOrZero(
    props.enemy?.toughness?.initialValue ??
      props.enemy?.stats?.initialToughness ??
      maxToughness
  );
  return {
    eventLane: createEmptyTimelineLane({
      id: topology.eventLane?.laneId ?? 'enemy-events',
      kind: 'enemy-event',
      type: 'enemy',
      name: props.enemy?.name || '敌人',
      detail: '事件 / 状态',
      editable: !props.planningReview,
      identity: {
        kind: 'enemy',
        enemyId: props.enemy?.enemyId ?? props.enemy?.id ?? '',
        label: props.enemy?.name || '敌人',
        initial: Array.from(String(props.enemy?.name || '敌'))[0] ?? '敌',
        iconUrl: props.enemy?.icon ? `/assets/loadout/${props.enemy.icon}` : '',
        accentColor: '#e1848e',
      },
      effectIntervals,
    }),
    hpCurveLane: createEmptyTimelineLane({
      id: topology.hpCurve?.laneId ?? 'enemy-hp-curve',
      kind: 'enemy-hp-curve',
      type: 'curve',
      name: props.planningReview ? '生命' : 'HP',
      detail: props.enemy?.name || '敌人',
      editable: false,
      identity: {
        kind: 'enemy',
        label: props.enemy?.name || '敌人',
        accentColor: '#ef767a',
      },
      curve: createTimelineStateCurve({
        trackKey: 'enemyHpDamage',
        fallbackInitialValue: maxHp,
        fallbackMaxValue: maxHp || null,
      }),
    }),
    toughnessCurveLane: createEmptyTimelineLane({
      id: topology.toughnessCurve?.laneId ?? 'enemy-toughness-curve',
      kind: 'enemy-toughness-curve',
      type: 'curve',
      name: '韧性',
      detail: props.enemy?.name || '敌人',
      editable: false,
      identity: {
        kind: 'enemy',
        label: props.enemy?.name || '敌人',
        accentColor: '#e8c36a',
      },
      curve: createTimelineStateCurve({
        trackKey: 'enemyToughnessDamage',
        fallbackInitialValue: initialToughness,
        fallbackMaxValue: maxToughness || null,
      }),
    }),
  };
}

function createTimelineTuningMarkLanes() {
  const tracks = props.tuningMarkCurveProjection?.visibleTracks ?? [];
  if (tracks.length === 0) {
    return props.tuningMarkCurveProjection?.applied
      ? [
          createEmptyTimelineLane({
            id: 'tuning-mark-empty',
            kind: 'tuning-mark-empty',
            type: 'tuning-mark',
            name: '队伍印记',
            detail: '暂无已验证印记变化',
            editable: false,
            identity: { accentColor: '#8f9aa3' },
          }),
        ]
      : [];
  }
  return tracks.map((track, index) =>
    createEmptyTimelineLane({
      id: `tuning-mark-${track.markId}`,
      kind: 'tuning-mark-curve',
      type: 'curve',
      name: track.label,
      detail: index === 0 ? '队伍印记' : '队伍共享',
      editable: false,
      identity: {
        kind: 'tuning-mark',
        markId: track.markId,
        profileKey: track.profileKey,
        accentColor: track.color,
      },
      curve: createTimelineTuningMarkCurve(track),
    })
  );
}

function createTimelineTuningMarkCurve(track) {
  const cursorValue = track.valueAtTime(timelineCursor.value.timeMs);
  return {
    trackKey: track.trackKey,
    curveKind: 'tuning-mark',
    markId: track.markId,
    profileKey: track.profileKey,
    elementName: track.elementName,
    color: track.color,
    initialValue: track.initialValue,
    currentValue: track.currentValue,
    cursorValue,
    cursorYPercent: 100 - (cursorValue / track.maxValue) * 100,
    maxValue: track.maxValue,
    pointCount: track.semanticNodeCount,
    displayPointCount: track.displayPointCount,
    simulationPointCount: track.simulationPointCount,
    semanticNodes: track.semanticNodes,
    stepPoints: track.linePoints
      .map(point => `${point.xPercent},${point.yPercent}`)
      .join(' '),
  };
}

function createEmptyTimelineLane({
  id,
  kind,
  type,
  actorId = '',
  name,
  detail,
  editable,
  identity = null,
  curve = null,
  effectIntervals = [],
}) {
  return {
    id,
    kind,
    type,
    actorId,
    name,
    detail,
    editable,
    identity,
    curve,
    actions: [],
    cooldownWindows: [],
    cooldownSlotCount: 0,
    reviewHits: [],
    effectIntervals: [...effectIntervals],
  };
}

function formatTopologyCurveCursorValue(curve) {
  const current = formatCompactNumber(curve.cursorValue);
  const max = strictNumberOrNull(curve.maxValue);
  return max == null ? current : `${current} / ${formatCompactNumber(max)}`;
}

function formatTopologyCurveInitialValue(curve) {
  const initial = formatCompactNumber(curve.initialValue);
  const max = strictNumberOrNull(curve.maxValue);
  return max == null ? initial : `${initial} / ${formatCompactNumber(max)}`;
}

function formatTopologyCurveLaneValue(lane) {
  return isTimelineInitialEnergyLane(lane)
    ? formatTopologyCurveInitialValue(lane.curve)
    : formatTopologyCurveCursorValue(lane.curve);
}

function isTimelineInitialEnergyLane(lane) {
  return [
    'actor-energy-curve',
    'kibo-energy-curve',
    'actor-special-resource-curve',
  ].includes(lane?.kind);
}

function isTimelineInitialEnergyEditable(lane) {
  if (!props.initialEnergyEditing || !isTimelineInitialEnergyLane(lane)) {
    return false;
  }
  if (lane.kind === 'kibo-energy-curve' && !Number(lane.identity?.kiboId)) {
    return false;
  }
  if (
    lane.kind === 'actor-special-resource-curve' &&
    lane.curve?.scenarioConfigurable !== true
  ) {
    return false;
  }
  return Number(lane.curve?.maxValue) > 0;
}

function commitTimelineInitialEnergy(lane, currentValue) {
  if (!isTimelineInitialEnergyEditable(lane)) return;
  const ownerKind =
    lane.kind === 'kibo-energy-curve'
      ? 'kibo'
      : lane.kind === 'actor-special-resource-curve'
        ? 'special-resource'
        : 'actor';
  emit('update-initial-energy', {
    ownerKind,
    actorId: lane.actorId,
    characterId: lane.identity?.characterId ?? null,
    slotId: lane.identity?.slotId ?? '',
    kiboId: lane.identity?.kiboId ?? null,
    kiboName: lane.identity?.kiboName ?? null,
    resourceIdentity: lane.identity?.resourceIdentity ?? null,
    resourceName: lane.curve.resourceName ?? lane.name ?? null,
    currentValue,
    maxValue: lane.curve.maxValue,
    inputStep: lane.curve.inputStep,
  });
}

function createTimelineStateCurve({
  trackKey,
  actorId = '',
  slotId = '',
  kiboId = null,
  curveKind = null,
  resourceIdentity = null,
  resourceName = null,
  color = null,
  runtimeCurveEnabled = true,
  fallbackInitialValue = 0,
  fallbackMaxValue = null,
}) {
  const runtimeCurve = runtimeCurveEnabled
    ? resolveRuntimeStateCurve(trackKey, {
        actorId,
        slotId,
        kiboId,
        curveKind,
        resourceIdentity,
        resourceName,
        color,
      })
    : null;
  const stateMetric = runtimeCurve?.stateMetric ?? null;
  const initialValue = numberOrZero(
    stateMetric?.initialValue ?? fallbackInitialValue
  );
  const maxValue = strictNumberOrNull(
    stateMetric?.maxValue ?? fallbackMaxValue
  );
  const displaySeries = projectTimelineStateDisplaySeries({
    trackKey,
    points: runtimeCurve?.points ?? [],
    initialValue,
    maxValue,
    durationMs: props.durationMs,
    ...(props.planningReview ? { semanticClusterMs: 0 } : {}),
    resolveStatePointId: point => props.planningReview ? point.sourceDeltaId :
      runtimeStatePointContextByDeltaId.value.get(point.sourceDeltaId)?.statePointId ?? '',
  });
  const cursorValue = displaySeries.valueAtTime(timelineCursor.value.timeMs);

  return {
    trackKey,
    actorId,
    slotId,
    kiboId,
    curveKind,
    resourceIdentity,
    resourceName,
    color,
    initialValue,
    currentValue: displaySeries.currentValue,
    cursorValue,
    cursorYPercent: 100 - (cursorValue / displaySeries.maxValue) * 100,
    maxValue: displaySeries.maxValue,
    inputStep: strictPositiveNumberOrNull(runtimeCurve?.inputStep) ?? 0.01,
    scenarioConfigurable: runtimeCurve?.scenarioConfigurable === true,
    pointCount: displaySeries.semanticNodeCount,
    displayPointCount: displaySeries.displayPointCount,
    simulationPointCount: displaySeries.simulationPointCount,
    semanticNodes: displaySeries.semanticNodes,
    stepPoints: displaySeries.linePoints
      .map(point => `${point.xPercent},${point.yPercent}`)
      .join(' '),
    observed: Number.isFinite(stateMetric?.initialValue),
  };
}

function resolveRuntimeStateCurve(trackKey, { actorId, slotId, kiboId }) {
  if (props.planningReview && trackKey === 'actorHpDamage') {
    return props.planningReview.runtimeStateCurves.resources.curvesByActorHp.find(curve => curve.actorId === actorId);
  }
  if (String(trackKey).startsWith('specialResource:')) {
    return (
      props.runtimeStateCurves?.resources?.curvesBySpecialResource?.find(
        curve => curve.trackKey === trackKey && curve.actorId === actorId
      ) ?? null
    );
  }
  if (trackKey === 'selfEnergyChange') {
    return (
      props.runtimeStateCurves?.resources?.curvesByActor?.find(
        curve => curve.actorId === actorId
      ) ?? null
    );
  }
  if (trackKey === 'kiboEnergyChange') {
    if (props.planningReview) {
      return props.planningReview.runtimeStateCurves.resources.curvesByKibo.find(curve => curve.actorId === actorId);
    }
    return (
      props.runtimeStateCurves?.resources?.curvesByKibo?.find(curve => {
        if (slotId && curve.slotId === slotId) return true;
        return kiboId != null && Number(curve.kiboId) === Number(kiboId);
      }) ?? null
    );
  }
  const metricKey = trackKey === 'enemyHpDamage' ? 'hp' : 'toughness';
  return {
    stateMetric: props.runtimeStateCurves?.enemy?.stateMetrics?.[metricKey],
    points: props.runtimeStateCurves?.enemy?.points ?? [],
  };
}

function formatCompactNumber(value) {
  return Number(numberOrZero(value).toFixed(2)).toLocaleString('zh-CN');
}

function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function strictNumberOrNull(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function strictPositiveNumberOrNull(value) {
  const number = strictNumberOrNull(value);
  return number != null && number > 0 ? number : null;
}
function isActionInSelectedBatch(action) {
  return Boolean(
    selectedBatchId.value &&
    action.generationBatch?.batchId === selectedBatchId.value
  );
}

function isActionEditFocused(action) {
  return Boolean(getActionEditFocusField(action));
}

function isTimelineActionResultEditVisible(action) {
  return getTimelineActionResultEditCommand(action).actionId === action.id;
}

function getTimelineActionResultEditCommand(action) {
  const command = props.mainFlowCommandSurface?.runtimeActionEdit ?? {};
  if (!action?.id || command.actionId !== action.id) {
    return {};
  }
  return command;
}

function focusTimelineActionResult(action) {
  const command = getTimelineActionResultEditCommand(action);
  if (!command.enabled || !command.action?.canRun) {
    return;
  }
  emit('dispatch-flow-action', command.action);
}

function getActionEditFocusField(action) {
  const focus = props.actionEditFocus;
  if (!action?.id || !focus?.actionId || action.id !== focus.actionId) {
    return '';
  }
  return normalizeActionEditFocusField(focus.fieldKey);
}

function getActionEditFocusLabel(action) {
  return isActionEditFocused(action)
    ? (props.actionEditFocus?.label ?? '')
    : '';
}

function getActionEditFocusSummary(action) {
  return isActionEditFocused(action)
    ? (props.actionEditFocus?.changeSummary ?? '')
    : '';
}

function getActionEditFocusSource(action) {
  return isActionEditFocused(action)
    ? (props.actionEditFocus?.focusSource ?? '')
    : '';
}

function normalizeActionEditFocusField(fieldKey) {
  if (fieldKey === 'damageSegmentIndex') {
    return 'actionVariantIndex';
  }
  if (fieldKey === 'laneId') {
    return 'actorCharacterId';
  }
  return fieldKey || '';
}

const marksTrackRef = ref(null);
const syncCurvesRef = ref(null);
let syncingTimelineScroll = false;

const CN_SLOT_COLOR_VARS = ['--slot-a', '--slot-b', '--slot-c'];
const CN_KIBO_COLOR_VARS = ['--kibo-1', '--kibo-2', '--kibo-3'];

function cnLaneColorVar(lane) {
  const idx = Math.max(0, Number(lane?.identity?.slotIndex ?? 0));
  return lane?.kind === 'actor-kibo'
    ? CN_KIBO_COLOR_VARS[idx % CN_KIBO_COLOR_VARS.length]
    : CN_SLOT_COLOR_VARS[idx % CN_SLOT_COLOR_VARS.length];
}

function cnStanceAvoidRangesForLane(lane) {
  if (!lane || lane.kind !== 'actor-action') return [];
  const duration = Math.max(1, props.durationMs || 1);
  const trackPx = Math.max(1, timelineTrackWidthPx.value || viewportClientWidth.value || 1000);
  const ranges = [];
  const isTopLane = timelineLanes.value[0]?.id === lane.id;

  if (isTopLane) {
    const cursorPx = (timelineCursor.value.timeMs / duration) * trackPx;
    ranges.push([cursorPx - 8, cursorPx + 8]);

    const kill = cnKillMarker.value;
    const killHidden = Boolean(activeCnHandoffOverlay.value && activeCnHandoffOverlay.value.laneId === lane.id);
    if (kill && !killHidden) {
      const killPx = (kill.elapsedMs / duration) * trackPx;
      const badgeW = Math.max(54, estimateCnHandoffLabelWidthPx(kill.badgeText || '击杀 0.00s', { mono: true }) + 8);
      if (kill.badgeSide === 'left') {
        ranges.push([killPx - badgeW - 6, killPx + 2]);
      } else {
        ranges.push([killPx - 2, killPx + badgeW + 6]);
      }
    }
  }

  const overlay = activeCnHandoffOverlay.value;
  if (overlay && overlay.laneId === lane.id && Array.isArray(overlay.topBandOccupiedPx)) {
    for (const [a, b] of overlay.topBandOccupiedPx) {
      if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
        ranges.push([a - 2, b + 2]);
      }
    }
  } else if (isTopLane) {
    const align = cnActionDragAlign.value;
    if (align && Number.isFinite(align.startMs)) {
      const xPx = (align.startMs / duration) * trackPx;
      const pillW = estimateCnHandoffLabelWidthPx(align.pillText || '', { mono: true }) + 8;
      const pillLeft = align.nearRight ? xPx - 4 - pillW : xPx + 4;
      ranges.push([pillLeft - 2, pillLeft + pillW + 2]);
    } else if (cnLibraryDrag.value?.targetLaneId === lane.id && Number.isFinite(cnLibraryDrag.value.startMs)) {
      const xPx = (cnLibraryDrag.value.startMs / duration) * trackPx;
      const text = cnLibraryDrag.value.handoffSnap
        ? formatCnHandoffSnapBanner(cnLibraryDrag.value.handoffSnap)
        : `${(cnLibraryDrag.value.startMs / 1000).toFixed(2)}s`;
      const pillW = estimateCnHandoffLabelWidthPx(text, { mono: true }) + 8;
      const pillLeft = cnDropTimeNearRight.value ? xPx - 4 - pillW : xPx + 4;
      ranges.push([pillLeft - 2, pillLeft + pillW + 2]);
    }
  }

  return ranges;
}

const cnVisibleEnemyDebuffs = computed(() => {
  const debuffs = props.cnTimelineOverlays?.enemyDebuffs ?? [];
  const filtered = props.cnOverlayLayers?.internalBuffs
    ? debuffs
    : debuffs.filter(bar => bar?.isInternalControl !== true);
  return filtered.map(bar => {
    const providerLabel = resolveCnBuffProviderLabel(bar);
    return providerLabel && bar?.providerLabel !== providerLabel
      ? { ...bar, providerLabel }
      : bar;
  });
});

function resolveCnBuffProviderLabel(bar) {
  return resolveCnBuffProviderName(bar, {
    actors: props.actors,
    kibos: props.kibos,
    report: props.cnSettledReport ?? props.cnPlanningReport,
  });
}

function cnBuffBarsForLane(lane) {
  const bars = props.cnTimelineOverlays?.buffBars ?? [];
  if (!lane?.actorId) return [];
  const showInternal = Boolean(props.cnOverlayLayers?.internalBuffs);
  const visibleFilter = b => showInternal || b?.isInternalControl !== true;
  if (lane.kind === 'actor-action') {
    const stanceWindows = props.cnStanceWindows ?? [];
    const effectiveReport = props.cnSettledReport ?? props.cnPlanningReport;
    const annotateEndReason = (candidate) => {
      const resolvedEnd = resolveCnBuffEndReason(candidate, {
        reason: candidate.reason ?? candidate.endReason,
        allBars: bars,
        report: effectiveReport,
        actions: props.actions,
      });
      return resolvedEnd.kind ? { ...candidate, endReasonKind: resolvedEnd.kind } : candidate;
    };
    return bars
      .filter(b => b.targetKind === 'hero' && b.targetId === lane.actorId && visibleFilter(b))
      .map(bar => {
        const effectiveProvider = resolveCnBuffEffectiveProvider(bar, {
          actors: props.actors,
          kibos: props.kibos,
          report: effectiveReport,
          actions: props.actions,
          allBars: bars,
        });
        const enriched = {
          ...bar,
          ...(effectiveProvider.providerKey ? { providerKey: effectiveProvider.providerKey } : {}),
          ...(effectiveProvider.providerName ? { providerLabel: effectiveProvider.providerName } : {}),
          ...(effectiveProvider.inheritedOnSwitch ? { inheritedOnSwitch: true } : {}),
        };
        if (!enriched.isStance && enriched.elementId !== 101010129 && enriched.coreBuffRole !== 'core-stance') {
          return annotateEndReason(enriched);
        }
        const matched = stanceWindows.find(
          w =>
            (enriched.applicationId != null && w.applicationId === enriched.applicationId) ||
            (w.actorId === lane.actorId && w.elementId === enriched.elementId && w.startMs === enriched.startMs && w.endMs === enriched.endMs),
        );
        if (!matched) return annotateEndReason({ ...enriched, isStance: true });
        return annotateEndReason({
          ...enriched,
          isStance: true,
          actionId: enriched.actionId ?? matched.actionId ?? null,
          rawEndMs: matched.rawEndMs ?? enriched.rawEndMs ?? null,
          reason: matched.reason ?? enriched.endReason ?? null,
          endReason: matched.reason ?? enriched.endReason ?? null,
          ...(enriched.livePreviewState ?? matched.livePreviewState
            ? { livePreviewState: enriched.livePreviewState ?? matched.livePreviewState }
            : {}),
        });
      });
  }
  if (lane.kind === 'actor-kibo') {
    const kiboId = lane.identity?.kiboId;
    return bars
      .filter(b =>
        b.targetKind === 'kibo' &&
        visibleFilter(b) &&
        (b.ownerActorId === lane.actorId || (kiboId != null && b.targetId === `pet:${lane.actorId}:${kiboId}`))
      )
      .map(bar => {
        const providerLabel = resolveCnBuffProviderLabel(bar);
        return providerLabel && bar.providerLabel !== providerLabel ? { ...bar, providerLabel } : bar;
      });
  }
  return [];
}

function cnCooldownBarsForLane(lane) {
  const bars = props.cnTimelineOverlays?.cooldownBars ?? [];
  if (!lane?.actorId) return [];
  if (lane.kind === 'actor-action') {
    return bars.filter(b => b.actorId === lane.actorId && b.petId == null);
  }
  if (lane.kind === 'actor-kibo') {
    return bars.filter(b => b.actorId === lane.actorId && b.petId != null);
  }
  return [];
}

function cnHitTopPx(lane) {
  if (cnExpandedLaneLayout.value && !isEmptyCompactKiboLane(lane)) {
    return getTimelineActionTop(lane, 0) + cnActionHeightPx(lane) + (lane?.kind === 'actor-kibo' ? 2 : 3);
  }
  const compact = props.cnTrackDensity === 'compact';
  const showBuffs = Boolean(props.cnOverlayLayers?.buffs);
  if (lane?.kind === 'actor-kibo') return compact ? 28 : 36;
  if (!showBuffs) return compact ? 45 : 59;
  return compact ? 48 : 62;
}

const timelineDurationOptions = computed(() => {
  const presets = [15000, ...WORKBENCH_TIMELINE_DURATION_OPTIONS_MS];
  const seen = new Set();
  const list = [];
  for (const ms of presets) {
    if (!Number.isFinite(ms) || ms <= 0 || seen.has(ms)) continue;
    seen.add(ms);
    list.push({ value: ms, label: `${ms / 1000}s` });
  }
  const current = Number(props.durationMs);
  if (Number.isFinite(current) && current > 0 && !seen.has(current)) {
    const secText = Number.isInteger(current / 1000)
      ? `${current / 1000}s`
      : `${(current / 1000).toFixed(1)}s`;
    list.push({ value: current, label: secText });
  }
  return list.sort((a, b) => a.value - b.value);
});

const CN_PLAYBACK_RATE_CYCLE = [0.5, 1, 1.5, 2];
const durationPillWrapRef = ref(null);
const durationPopoverOpen = ref(false);
const currentDurationLabel = computed(() => {
  const matched = timelineDurationOptions.value.find(
    option => Number(option.value) === Number(props.durationMs)
  );
  if (matched) return matched.label;
  const sec = Number(props.durationMs) / 1000;
  return Number.isFinite(sec) && sec > 0
    ? Number.isInteger(sec)
      ? `${sec}s`
      : `${sec.toFixed(1)}s`
    : '15s';
});

function cyclePlaybackRate() {
  const current = Number(props.playbackRate) || 1;
  const idx = CN_PLAYBACK_RATE_CYCLE.indexOf(current);
  const next = CN_PLAYBACK_RATE_CYCLE[(idx + 1) % CN_PLAYBACK_RATE_CYCLE.length];
  emit('update-playback-rate', next);
}

function handleDurationPopoverOutsidePointerDown(event) {
  if (!durationPopoverOpen.value) return;
  if (durationPillWrapRef.value?.contains?.(event.target)) return;
  closeDurationPopover();
}

function handleDurationPopoverKeydown(event) {
  if (durationPopoverOpen.value && event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeDurationPopover();
  }
}

function closeDurationPopover() {
  if (!durationPopoverOpen.value) return;
  durationPopoverOpen.value = false;
  if (typeof document !== 'undefined') {
    document.removeEventListener('pointerdown', handleDurationPopoverOutsidePointerDown, true);
    document.removeEventListener('keydown', handleDurationPopoverKeydown, true);
  }
}

function toggleDurationPopover() {
  if (durationPopoverOpen.value) {
    closeDurationPopover();
    return;
  }
  durationPopoverOpen.value = true;
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', handleDurationPopoverOutsidePointerDown, true);
    document.addEventListener('keydown', handleDurationPopoverKeydown, true);
  }
}

function selectTimelineDurationOption(value) {
  closeDurationPopover();
  emit('update-duration', Number(value));
}

function cnActionHeightPx(lane) {
  const compact = props.cnTrackDensity === 'compact';
  const showBuffs = Boolean(props.cnOverlayLayers?.buffs);
  const baseHero = showBuffs ? (compact ? 22 : 28) : (compact ? 32 : 42);
  const baseKibo = showBuffs ? (compact ? 15 : 19) : (compact ? 20 : 26);
  if (cnExpandedLaneLayout.value && !isEmptyCompactKiboLane(lane)) {
    const laneHeight = getTimelineLaneHeight(lane);
    if (lane?.kind === 'actor-kibo') {
      const kiboCap = compact ? (showBuffs ? 24 : 30) : (showBuffs ? 28 : 34);
      return Math.min(kiboCap, Math.max(baseKibo, Math.round(laneHeight * (compact ? 0.26 : 0.3))));
    }
    const heroCap = compact ? (showBuffs ? 38 : 44) : (showBuffs ? 44 : 52);
    return Math.min(heroCap, Math.max(baseHero, Math.round(laneHeight * (compact ? 0.24 : 0.27))));
  }
  if (lane?.kind === 'actor-kibo') {
    return baseKibo;
  }
  return baseHero;
}

function isCnCompactActionEndClamped(leftPercent, minWidthPx = CN_COMPACT_ACTION_MIN_WIDTH_PX) {
  if (!props.compactPlanning || !(minWidthPx > 0)) return false;
  const trackWidthPx = Number(timelineTrackWidthPx.value);
  const fallbackTrackWidthPx =
    (Math.max(1000, Number(props.durationMs) || 15000) / 1000) *
    WORKBENCH_TIMELINE_BASE_PIXELS_PER_SECOND *
    timelineZoom.value;
  const resolvedTrackWidthPx =
    Number.isFinite(trackWidthPx) && trackWidthPx > 0 ? trackWidthPx : fallbackTrackWidthPx;
  const innerTrackWidthPx = Math.max(1, resolvedTrackWidthPx - 2);
  const remainingPx = ((100 - clampPercent(leftPercent)) / 100) * innerTrackWidthPx;
  return remainingPx < minWidthPx + 0.5;
}

function cnLibraryInstantGhostStyle(lane) {
  const drag = cnLibraryDrag.value;
  if (!drag) return {};
  const duration = Math.max(1, props.durationMs || 1);
  const left = clampPercent((drag.startMs / duration) * 100);
  const estMs = Number(drag.estimatedDurationMs) > 0 ? Number(drag.estimatedDurationMs) : 1200;
  const rawWidth = Math.max(0.8, (estMs / duration) * 100);
  const width = Math.min(100 - left, rawWidth);
  const endClamped = props.compactPlanning && isCnCompactActionEndClamped(left, 24);
  return {
    ...(endClamped ? { left: 'auto', right: '0px' } : { left: `${left}%` }),
    width: `${Math.max(0.4, width)}%`,
    top: `${getTimelineActionTop(lane, 0)}px`,
    height: `${cnActionHeightPx(lane)}px`,
  };
}

function handleSelectCnBuff(bar) {
  emit('select-focus-item', { kind: 'buff', id: bar.id, data: bar });
}

function handleSelectCnCooldown(bar) {
  emit('select-focus-item', { kind: 'cd', id: bar.id, data: bar });
}

function handleSelectCnMark(item) {
  emit('select-focus-item', { kind: 'mark', id: item.segment.id, data: item });
}

const cnHitCandidatePopover = ref(null);
const cnHitCandidatePopoverRef = ref(null);
let cnHitPointerGesture = null;
let cnHitSuppressNextClick = false;
let cnHitSuppressClickTimer = null;

function stopCnHitPointerTracking() {
  if (typeof window !== 'undefined') {
    window.removeEventListener('pointermove', onCnHitPointerMove, true);
    window.removeEventListener('pointerup', onCnHitPointerUp, true);
    window.removeEventListener('pointercancel', onCnHitPointerCancel, true);
    window.removeEventListener('blur', onCnHitWindowBlur, false);
  }
}

function scheduleSuppressCnHitClick() {
  cnHitSuppressNextClick = true;
  if (cnHitSuppressClickTimer) clearTimeout(cnHitSuppressClickTimer);
  cnHitSuppressClickTimer = setTimeout(() => {
    cnHitSuppressNextClick = false;
    cnHitSuppressClickTimer = null;
  }, 0);
}

function onCnHitPointerMove(event) {
  if (!cnHitPointerGesture) return;
  if (cnHitPointerGesture.pointerId != null && event.pointerId != null && event.pointerId !== cnHitPointerGesture.pointerId) return;
  const dist = Math.hypot(event.clientX - cnHitPointerGesture.startX, event.clientY - cnHitPointerGesture.startY);
  if (dist > cnHitPointerGesture.maxMoved) {
    cnHitPointerGesture.maxMoved = dist;
  }
  if (cnHitPointerGesture.maxMoved >= 4 || dragState.value?.moved || boxSelectionState.value?.active) {
    cnHitPointerGesture.cancelled = true;
  }
}

function onCnHitPointerUp(event) {
  if (!cnHitPointerGesture) return;
  if (cnHitPointerGesture.pointerId != null && event.pointerId != null && event.pointerId !== cnHitPointerGesture.pointerId) return;
  const finalDist = Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
    ? Math.hypot(event.clientX - cnHitPointerGesture.startX, event.clientY - cnHitPointerGesture.startY)
    : 0;
  const exceeded = Math.max(cnHitPointerGesture.maxMoved, finalDist) >= 4 ||
    cnHitPointerGesture.cancelled ||
    Boolean(dragState.value?.moved) ||
    Boolean(boxSelectionState.value?.active);
  stopCnHitPointerTracking();
  cnHitPointerGesture = null;
  if (exceeded) {
    scheduleSuppressCnHitClick();
  }
}

function onCnHitPointerCancel() {
  if (!cnHitPointerGesture) return;
  stopCnHitPointerTracking();
  cnHitPointerGesture = null;
  scheduleSuppressCnHitClick();
}

function onCnHitWindowBlur(event) {
  if (event?.target && event.target !== window) return;
  onCnHitPointerCancel();
}

function onCnHitPointerDown(event) {
  stopCnHitPointerTracking();
  cnHitSuppressNextClick = false;
  if (cnHitSuppressClickTimer) {
    clearTimeout(cnHitSuppressClickTimer);
    cnHitSuppressClickTimer = null;
  }
  cnHitPointerGesture = {
    startX: event.clientX,
    startY: event.clientY,
    maxMoved: 0,
    pointerId: event.pointerId ?? null,
    cancelled: false,
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', onCnHitPointerMove, true);
    window.addEventListener('pointerup', onCnHitPointerUp, true);
    window.addEventListener('pointercancel', onCnHitPointerCancel, true);
    window.addEventListener('blur', onCnHitWindowBlur, false);
  }
}

const cnHitCandidatePopoverStyle = computed(() => {
  const pop = cnHitCandidatePopover.value;
  if (!pop) return {};
  const vw = typeof window !== 'undefined' ? (window.innerWidth || 1440) : 1440;
  const vh = typeof window !== 'undefined' ? (window.innerHeight || 900) : 900;
  const w = Math.min(320, vw - 16);
  const estH = Math.min(300, 44 + pop.candidates.length * 44);
  const left = Math.max(8, Math.min(vw - w - 8, pop.anchorX - w / 2));
  const belowTop = pop.anchorY + 6;
  const top = belowTop + estH <= vh - 8 ? belowTop : Math.max(8, pop.anchorY - estH - 6);
  return {
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
    width: `${Math.round(w)}px`,
  };
});

function handleCnHitCandidateOutsidePointerDown(event) {
  if (!cnHitCandidatePopover.value) return;
  if (cnHitCandidatePopoverRef.value?.contains(event.target)) return;
  closeCnHitCandidatePopover(false);
}

function closeCnHitCandidatePopover(restoreFocus = false) {
  const opener = cnHitCandidatePopover.value?.opener;
  cnHitCandidatePopover.value = null;
  if (typeof document !== 'undefined') {
    document.removeEventListener('pointerdown', handleCnHitCandidateOutsidePointerDown, true);
  }
  if (restoreFocus && opener?.isConnected) {
    nextTick(() => opener.focus?.({ preventScroll: true }));
  }
}

function handleCnHitCandidateKeydown(event) {
  const pop = cnHitCandidatePopover.value;
  if (!pop) return;
  const opts = [...(cnHitCandidatePopoverRef.value?.querySelectorAll?.('[data-testid="cn-hit-candidate-option"]') ?? [])];
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeCnHitCandidatePopover(true);
    return;
  }
  if (!opts.length) return;
  const curIdx = opts.indexOf(document.activeElement);
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    const next = curIdx >= 0 ? (curIdx + 1) % opts.length : 0;
    pop.focusIndex = next;
    opts[next]?.focus();
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    const prev = curIdx >= 0 ? (curIdx - 1 + opts.length) % opts.length : opts.length - 1;
    pop.focusIndex = prev;
    opts[prev]?.focus();
  } else if (event.key === 'Home') {
    event.preventDefault();
    pop.focusIndex = 0;
    opts[0]?.focus();
  } else if (event.key === 'End') {
    event.preventDefault();
    pop.focusIndex = opts.length - 1;
    opts.at(-1)?.focus();
  }
}

function emitSingleCnHitFocus(cand, fallbackHit = null) {
  const reviewIds = cand.reviewId ? [cand.reviewId] : (fallbackHit?.reviewIds?.length ? fallbackHit.reviewIds : fallbackHit?.ids ?? []);
  if (reviewIds.length) selectReviewPoint(reviewIds, cand.timeMs);
  const focusId = cand.hitKey ?? fallbackHit?.primaryHitKey ?? fallbackHit?.ids?.[0] ?? `hit:${cand.timeMs}`;
  emit('select-focus-item', {
    kind: 'hit',
    id: focusId,
    data: {
      ...(fallbackHit ?? {}),
      ...cand,
      hitKey: focusId,
      hitKeys: [focusId],
      selections: cand.selection ? [cand.selection] : [],
      selection: cand.selection ?? null,
      snapshotIndex: cand.snapshotIndex ?? cand.selection?.snapshotIndex ?? null,
      targetId: cand.targetId ?? cand.selection?.targetId ?? null,
      actionId: cand.actionId ?? fallbackHit?.actionId ?? null,
    },
  });
}

function pickCnHitCandidate(cand) {
  closeCnHitCandidatePopover(false);
  emitSingleCnHitFocus(cand);
}

function openCnHitCandidateGraph(cand) {
  const popoverOpener = cnHitCandidatePopover.value?.opener ?? null;
  const persistentOpener = popoverOpener?.isConnected
    ? popoverOpener
    : (typeof document !== 'undefined'
        ? (cand.hitKey
            ? document.querySelector(`[data-testid="cn-timeline-review-hit"][data-hit-key="${String(cand.hitKey).replace(/"/g, '\\"')}"]`)
            : null)
          ?? (cand.timeMs != null
            ? document.querySelector(`[data-testid="cn-timeline-review-hit"][data-time-ms="${cand.timeMs}"]`)
            : null)
        : null);
  closeCnHitCandidatePopover(false);
  const selection = {
    trackKey: 'enemyHpDamage',
    ...(cand.selection ?? {}),
    hitKey: cand.selection?.hitKey ?? cand.hitKey,
    targetId: cand.selection?.targetId ?? cand.targetId ?? null,
    snapshotIndex: cand.selection?.snapshotIndex ?? cand.snapshotIndex ?? null,
    timeMs: cand.timeMs ?? cand.selection?.timeMs ?? null,
    actionId: cand.actionId ?? cand.selection?.actionId ?? null,
    actorId: cand.actorId ?? cand.selection?.actorId ?? null,
    actionHitOrdinal: cand.actionHitOrdinal ?? cand.selection?.actionHitOrdinal ?? null,
    markerOrdinal: cand.markerOrdinal ?? cand.selection?.markerOrdinal ?? null,
    sameTimeOrdinal: cand.sameTimeOrdinal ?? cand.selection?.sameTimeOrdinal ?? null,
    editFastMarker: Boolean(cand.editFastMarker || cand.selection?.editFastMarker),
  };
  emit('open-hit-graph', {
    selection,
    candidate: cand,
    origin: 'panel',
    opener: persistentOpener,
    nodeId: null,
  });
}

function formatCnHitCandidateOrdinal(cand, idx = 0) {
  if (Number.isSafeInteger(cand?.actionHitOrdinal) && cand.actionHitOrdinal > 0) {
    return `#${cand.actionHitOrdinal}`;
  }
  if (cand?.snapshotIndex != null && Number.isFinite(Number(cand.snapshotIndex))) {
    return `快照 #${Number(cand.snapshotIndex) + 1}`;
  }
  return `快照 #${idx + 1}`;
}

function handleSelectCnHit(hit, lane, event) {
  if (dragState.value?.moved || boxSelectionState.value?.active) return;
  if (cnHitSuppressNextClick) {
    cnHitSuppressNextClick = false;
    if (cnHitSuppressClickTimer) {
      clearTimeout(cnHitSuppressClickTimer);
      cnHitSuppressClickTimer = null;
    }
    stopCnHitPointerTracking();
    cnHitPointerGesture = null;
    return;
  }
  if (cnHitPointerGesture) {
    const endDist = event && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
      ? Math.hypot(event.clientX - cnHitPointerGesture.startX, event.clientY - cnHitPointerGesture.startY)
      : 0;
    const exceeded = Math.max(cnHitPointerGesture.maxMoved, endDist) >= 4 || cnHitPointerGesture.cancelled;
    stopCnHitPointerTracking();
    cnHitPointerGesture = null;
    if (exceeded) return;
  }

  // Collect all overlapping diamond markers in the SAME lane at the click point using actual rotated bounding boxes
  const clickX = event?.clientX;
  const clickY = event?.clientY;
  const hasRealPointerCoords = Number.isFinite(clickX) && Number.isFinite(clickY) && (clickX !== 0 || clickY !== 0);
  const matchedHits = [{ hit, centerDist: 0 }];

  if (props.compactPlanning && hasRealPointerCoords && lane && event?.currentTarget) {
    const rowEl = event.currentTarget.closest('[data-testid="workbench-timeline-row"]');
    if (rowEl) {
      const buttons = rowEl.querySelectorAll('[data-testid="cn-timeline-review-hit"]');
      matchedHits.length = 0;
      buttons.forEach(btn => {
        const idx = Number(btn.dataset.hitIndex);
        const laneHit = Number.isInteger(idx) ? lane.reviewHits?.[idx] : null;
        if (!laneHit) return;
        const r = btn.getBoundingClientRect();
        const isClickedEl = btn === event.currentTarget;
        const hasBox = r.width > 0 && r.height > 0;
        const containsPoint = hasBox &&
          clickX >= r.left - 1 && clickX <= r.right + 1 &&
          clickY >= r.top - 1 && clickY <= r.bottom + 1;
        if (isClickedEl || containsPoint) {
          const cx = r.left + r.width / 2;
          matchedHits.push({ hit: laneHit, centerDist: hasBox ? Math.abs(clickX - cx) : 0 });
        }
      });
      if (!matchedHits.length) matchedHits.push({ hit, centerDist: 0 });
    }
  }

  // Expand members of every matched diamond and deduplicate by selection (snapshotIndex + hitKey + targetId)
  const deduped = [];
  const seen = new Set();
  for (const { hit: mHit, centerDist } of matchedHits) {
    const members = Array.isArray(mHit.members) && mHit.members.length
      ? mHit.members
      : [{
          hitKey: mHit.primaryHitKey ?? mHit.hitKey ?? mHit.ids?.[0] ?? `hit:${mHit.timeMs}`,
          reviewId: mHit.reviewIds?.[0] ?? mHit.ids?.[0] ?? null,
          snapshotIndex: mHit.snapshotIndex ?? null,
          targetId: mHit.targetId ?? null,
          targetName: mHit.targetName ?? '',
          selection: mHit.selection ?? null,
          timeMs: mHit.timeMs,
          damage: mHit.totalDamage ?? mHit.primaryDamage ?? null,
          actionId: mHit.actionId ?? null,
          actionHitOrdinal: Number.isSafeInteger(mHit.actionHitOrdinal) && mHit.actionHitOrdinal > 0 ? mHit.actionHitOrdinal : null,
          ownerName: mHit.ownerName ?? '',
          skillName: mHit.skillName ?? '',
        }];
    for (const member of members) {
      const selKey = member.selection
        ? `${member.selection.snapshotIndex ?? ''}|${member.selection.hitKey ?? ''}|${member.selection.targetId ?? ''}`
        : `${member.snapshotIndex ?? ''}|${member.hitKey ?? ''}|${member.targetId ?? ''}`;
      if (seen.has(selKey)) continue;
      seen.add(selKey);
      deduped.push({ ...member, _centerDist: centerDist, _order: deduped.length });
    }
  }

  if (deduped.length <= 1) {
    closeCnHitCandidatePopover(false);
    const single = deduped[0];
    if (single) emitSingleCnHitFocus(single, hit);
    return;
  }

  // Sort candidates chronologically for clean reading, and focus the one closest to click center (tie-broken by order)
  deduped.sort((a, b) => (a.timeMs - b.timeMs) || (a._order - b._order));
  let bestIdx = 0;
  for (let i = 1; i < deduped.length; i++) {
    if (deduped[i]._centerDist < deduped[bestIdx]._centerDist - 0.5) bestIdx = i;
  }
  const hasDamage = deduped.some(c => c.damage != null && Number.isFinite(Number(c.damage)));
  const totalDamage = hasDamage ? deduped.reduce((sum, c) => sum + (Number(c.damage) || 0), 0) : null;
  const anchorRect = event?.currentTarget?.getBoundingClientRect?.();
  const hostThemeEl = resolveCnModalThemeSource(event?.currentTarget ?? null);
  const popoverTheme = hostThemeEl?.getAttribute?.('data-theme') === 'dark' ? 'dark' : 'light';
  cnHitCandidatePopover.value = {
    candidates: deduped,
    focusIndex: bestIdx,
    closestIndex: bestIdx,
    totalDamage,
    theme: popoverTheme,
    anchorX: hasRealPointerCoords ? clickX : (anchorRect ? anchorRect.left + anchorRect.width / 2 : 300),
    anchorY: hasRealPointerCoords ? clickY : (anchorRect ? anchorRect.bottom : 200),
    opener: event?.currentTarget ?? null,
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', handleCnHitCandidateOutsidePointerDown, true);
  }
  nextTick(() => {
    const opts = cnHitCandidatePopoverRef.value?.querySelectorAll?.('[data-testid="cn-hit-candidate-option"]');
    opts?.[bestIdx]?.focus?.({ preventScroll: true });
  });
}

watch(
  [() => props.planningContextKey, () => props.cnDefaultHits, timelineZoom],
  () => {
    if (cnHitCandidatePopover.value) closeCnHitCandidatePopover(false);
  },
);

function actionStyle(action, lane) {
  const previewOffsetMs = !props.planningMode && isDraggingAction(action.id)
    ? (dragState.value?.currentOffsetMs ?? 0)
    : 0;
  const left = clampPercent(
    ((action.startMs + previewOffsetMs) / props.durationMs) * 100
  );
  const width = getTimelineActionWidthPercent(action, left);
  const hasVisibleDuration =
    action?.type !== 'switch' && resolveTimelineActionDisplayDurationMs(action) > 0;
  const endClamped = hasVisibleDuration && isCnCompactActionEndClamped(left);
  return {
    ...(endClamped ? { left: 'auto', right: '0px' } : { left: `${left}%` }),
    top: `${getTimelineActionTop(lane, action.timelineSlot)}px`,
    width: `${width}%`,
    ...(props.compactPlanning
      ? {
          height: `${cnActionHeightPx(lane)}px`,
          ...(hasVisibleDuration
            ? { minWidth: `${CN_COMPACT_ACTION_MIN_WIDTH_PX}px` }
            : {}),
        }
      : {}),
  };
}

function placementGhostsForLane(lane) {
  const preview = props.actionPlacementPreview;
  if (!preview?.active) {
    return [];
  }
  const useSuggestedActions =
    props.actionPlacementMode === 'assisted' &&
    preview.proposal?.committable &&
    preview.proposedActions?.length;
  const actions = useSuggestedActions
    ? preview.proposedActions
    : preview.requestedActions;
  return (actions ?? []).filter(action => action.laneId === lane.id);
}

function actionPlacementGhostStyle(action, lane) {
  const left = clampPercent((Number(action.startMs) / props.durationMs) * 100);
  return {
    left: String(left) + '%',
    top: String(getTimelineActionTop(lane, action.timelineSlot)) + 'px',
    width: String(getTimelineActionWidthPercent(action, left)) + '%',
    transform: left >= 100 ? 'translateX(-100%)' : 'none',
  };
}

function actionPlacementGuideStyle(timeMs) {
  return {
    left: String(clampPercent((Number(timeMs) / props.durationMs) * 100)) + '%',
  };
}

function formatActionPlacementPreviewTitle(action) {
  const proposal = props.actionPlacementPreview?.proposal;
  const statusLabel =
    {
      valid: '位置合法',
      adjustable: '已有确定建议位置',
      blocked:
        props.actionPlacementMode === 'free'
          ? '存在冲突，自由模式仍保留请求位置'
          : '当前位置不可提交',
      unresolved: '条件待确认，保持请求位置',
    }[proposal?.status] ?? '位置预览';
  const requestedFrame = msToFrame(proposal?.requestedStartMs ?? 0);
  const suggestedFrame = msToFrame(proposal?.suggestedStartMs ?? 0);
  const frameText =
    requestedFrame === suggestedFrame
      ? String(requestedFrame) + 'F'
      : String(requestedFrame) + 'F -> ' + String(suggestedFrame) + 'F';
  const issue =
    proposal?.conflicts?.[0]?.message ??
    proposal?.adjustments?.[0]?.message ??
    proposal?.unresolved?.[0]?.message ??
    '';
  return [action.label, statusLabel, frameText, issue]
    .filter(Boolean)
    .join(' · ');
}

function getTimelineActionWidthPercent(action, leftPercent = 0) {
  if (action?.type === 'switch') return 0;
  const durationMs = Math.max(
    props.planningMode ? 0 : MIN_ACTION_DURATION_MS,
    resolveTimelineActionDisplayDurationMs(action)
  );
  return clampPercent(
    (durationMs / props.durationMs) * 100,
    0,
    Math.max(0, 100 - leftPercent)
  );
}

function resolveTimelineActionDurationMs(action) {
  if(props.planningMode)return Number.isFinite(action.durationMs)?Math.max(0,action.durationMs):0;
  const resolution = resolveVerifiedActionRuntimeResolution(
    props.verifiedCombatRuntime,
    action.id
  );
  return (
    Number(resolution?.actionBinding?.actualDurationMs) ||
    Number(action.durationMs) ||
    DEFAULT_TIMELINE_ACTION_DURATION_MS
  );
}

function resolveTimelineActionDisplayDurationMs(action){
  return props.planningMode&&Number.isFinite(action.displayDurationMs)?action.displayDurationMs:resolveTimelineActionDurationMs(action);
}

function cooldownWindowStyle(window, lane) {
  const startMs = Math.max(0, Number(window.startMs) || 0);
  const endMs = Math.min(
    props.durationMs,
    Math.max(startMs, Number(window.endMs) || startMs)
  );
  return {
    left: `${clampPercent((startMs / props.durationMs) * 100)}%`,
    top: `${getTimelineCooldownTop(lane, window.cooldownSlot)}px`,
    width: `${clampPercent(((endMs - startMs) / props.durationMs) * 100, window.reviewId ? 0 : 0.5, 100)}%`,
  };
}

function effectIntervalStyle(interval, lane) {
  const startMs = Math.max(0, Number(interval.startMs) || 0);
  const endMs = Math.min(
    props.durationMs,
    Math.max(startMs, Number(interval.endMs) || startMs)
  );
  const top =
    getTimelineEffectTop(lane) +
    Math.max(0, Number(interval.timelineSlot) || 0) *
      (TIMELINE_EFFECT_INTERVAL_HEIGHT_PX + TIMELINE_EFFECT_INTERVAL_GAP_PX);
  return {
    left: String(clampPercent((startMs / props.durationMs) * 100)) + '%',
    top: String(top) + 'px',
    width:
      String(
        clampPercent(((endMs - startMs) / props.durationMs) * 100, interval.reviewId ? 0 : 1.5, 100)
      ) + '%',
  };
}

function effectLifecycleMarkerStyle(event, interval) {
  const durationMs = Math.max(
    WORKBENCH_FRAME_MS,
    Number(interval.endMs) - Number(interval.startMs)
  );
  const offsetMs = Math.max(
    0,
    Math.min(durationMs, Number(event.timeMs) - Number(interval.startMs))
  );
  return {
    left: String(clampPercent((offsetMs / durationMs) * 100)) + '%',
  };
}

function effectIntervalGlyph(interval) {
  return String(interval.effectName || interval.effectId || '+')
    .trim()
    .slice(0, 1)
    .toUpperCase();
}

function formatEffectIntervalStatus(interval) {
  if (interval.appliedToCalculators) return '已应用';
  if (interval.trackingStatus === 'unapplied') return '未应用';
  if (String(interval.trackingStatus ?? '').includes('tracking')) return '追踪';
  return interval.sourceStatus ? '追踪' : '';
}

function formatEffectIntervalTitle(interval) {
  if (interval.reviewId) {
    return `${interval.effectName} · ${interval.finalStacks} 层 · ${interval.startMs / 1000}–${interval.endMs / 1000} 秒`;
  }
  const lifecycleText = interval.lifecycleEvents
    .map(event => formatEffectLifecycleOperation(event.type))
    .join(' -> ');
  const stackText =
    interval.maxStacks > 1
      ? ' · 峰值 ' +
        String(interval.peakStacks) +
        '/' +
        String(interval.maxStacks) +
        ' 层'
      : '';
  const activeText = interval.activeAtScenarioEnd ? ' · 场景结束时仍生效' : '';
  const sourceAction = actionsById.value.get(interval.sourceActionId);
  const sourceText = sourceAction
    ? `来源 ${sourceAction.name || sourceAction.id}`
    : '来源动作未绑定';
  const trackingText = formatEffectIntervalStatus(interval) || '状态未标记';
  return (
    [
      interval.effectName || interval.effectId,
      interval.targetName || interval.targetId,
      sourceText,
      String(interval.startFrame) + 'F-' + String(interval.endFrame) + 'F',
      trackingText,
    ].join(' · ') +
    stackText +
    activeText +
    ' · ' +
    lifecycleText
  );
}

function selectCooldownWindow(window) {
  if (window.reviewId) {
    selectReviewPoint([window.reviewId], window.startMs);
    return;
  }
  if (!props.compactPlanning) {
    emitTimelineFrame({
      timeMs: window.startMs,
      source: 'timeline-cooldown-window',
    });
  }
  emit('select-action', { actionId: window.actionId, mode: 'replace' });
}

function formatEffectLifecycleOperation(type) {
  if (type === 'EFFECT_INHERITED') {
    return '继承';
  }
  if (type === 'EFFECT_APPLIED') {
    return '施加';
  }
  if (type === 'EFFECT_REFRESHED') {
    return '刷新';
  }
  if (type === 'EFFECT_REMOVED') {
    return '移除';
  }
  if (type === 'EFFECT_EXPIRED') {
    return '到期';
  }
  return type;
}

function formatEffectLifecycleMarkerTitle(event, interval) {
  const before = Number(event.stackBefore ?? event.before?.stacks ?? 0);
  const after = Number(event.stackAfter ?? event.after?.stacks ?? 0);
  const frame = Math.round(Number(event.timeMs) / WORKBENCH_FRAME_MS);
  return [
    interval.effectName || interval.effectId,
    formatEffectLifecycleOperation(event.type),
    `${before} -> ${after} 层`,
    `${frame}F`,
  ].join(' · ');
}

function selectEffectInterval(interval) {
  if (interval.reviewId) {
    selectReviewPoint([interval.reviewId], interval.startMs);
    return;
  }
  emit('select-effect-interval', {
    intervalId: interval.intervalId,
    eventId: interval.selectionEventId,
    actionId: interval.sourceActionId ?? '',
    timeMs: interval.endMs,
  });
}

function cnCooldownRailGeometry(lane) {
  const compact = props.cnTrackDensity === 'compact';
  const isKibo = lane?.kind === 'actor-kibo';
  if (cnExpandedLaneLayout.value && !isEmptyCompactKiboLane(lane)) {
    const laneHeight = getTimelineLaneHeight(lane);
    const height = isKibo ? (compact ? 10 : 12) : (compact ? 11 : 14);
    const bottom = isKibo ? (compact ? 5 : 6) : (compact ? 6 : 8);
    return {
      top: Math.max(20, laneHeight - height - bottom),
      bottom,
      height,
    };
  }
  if (isKibo) {
    return compact ? { top: 34, bottom: 3, height: 9 } : { top: 42, bottom: 4, height: 12 };
  }
  return compact ? { top: 58, bottom: 6, height: 10 } : { top: 74, bottom: 7, height: 13 };
}

function laneRowStyle(lane) {
  const height = getTimelineLaneHeight(lane);
  if (!props.compactPlanning) {
    return {
      height: `${height}px`,
      minHeight: `${height}px`,
    };
  }
  const cdGeo = cnCooldownRailGeometry(lane);
  return {
    height: `${height}px`,
    minHeight: `${height}px`,
    '--lane-accent': `var(${cnLaneColorVar(lane)})`,
    '--cn-cd-top': `${cdGeo.top}px`,
    '--cn-cd-bottom': `${cdGeo.bottom}px`,
    '--cn-cd-height': `${cdGeo.height}px`,
  };
}

function getTimelineActionTop(lane, slot) {
  if (props.compactPlanning) {
    const compact = props.cnTrackDensity === 'compact';
    const showBuffs = Boolean(props.cnOverlayLayers?.buffs);
    if (cnExpandedLaneLayout.value && !isEmptyCompactKiboLane(lane)) {
      const cdGeo = cnCooldownRailGeometry(lane);
      const actionH = cnActionHeightPx(lane);
      const isKibo = lane?.kind === 'actor-kibo';
      const topBound = isKibo
        ? (showBuffs ? (compact ? 15 : 19) : 6)
        : (showBuffs ? (compact ? 27 : 34) : 8);
      const hitReserve = isKibo ? 10 : 13;
      const bottomBound = Math.max(topBound, cdGeo.top - hitReserve - actionH);
      return Math.max(topBound, Math.round((topBound + bottomBound) / 2));
    }
    if (lane?.kind === 'actor-kibo') {
      return showBuffs ? (compact ? 14 : 18) : (compact ? 8 : 10);
    }
    return showBuffs ? (compact ? 26 : 34) : (compact ? 12 : 16);
  }
  const actorLane = lane?.kind === 'actor-action';
  const preferredTop = actorLane
    ? TIMELINE_ACTOR_ACTION_TOP_PX
    : TIMELINE_ACTION_TOP_PX;
  return (
    Math.max(
      preferredTop,
      getTimelineEffectAreaBottom(lane) + TIMELINE_EFFECT_SECTION_GAP_PX
    ) +
    Math.max(0, Number(slot) || 0) *
      (TIMELINE_ACTION_HEIGHT_PX + TIMELINE_ACTION_SLOT_GAP_PX)
  );
}

function getTimelineActionAreaBottom(lane) {
  const slotCount = getTimelineActionSlotCount(lane);
  return (
    getTimelineActionTop(lane, 0) +
    slotCount * TIMELINE_ACTION_HEIGHT_PX +
    Math.max(0, slotCount - 1) * TIMELINE_ACTION_SLOT_GAP_PX
  );
}

function getTimelineEffectTop() {
  return TIMELINE_EFFECT_TOP_PX;
}

function getTimelineEffectAreaBottom(lane) {
  const effectSlotCount = getTimelineEffectSlotCount(lane);
  if (effectSlotCount === 0) return TIMELINE_EFFECT_TOP_PX;
  return (
    getTimelineEffectTop() +
    effectSlotCount * TIMELINE_EFFECT_INTERVAL_HEIGHT_PX +
    Math.max(0, effectSlotCount - 1) * TIMELINE_EFFECT_INTERVAL_GAP_PX
  );
}

function getTimelineDataTop(lane) {
  return getTimelineCooldownAreaBottom(lane) + TIMELINE_DATA_GAP_PX;
}

function getTimelineCooldownTop(lane, slot = 0) {
  return (
    getTimelineActionAreaBottom(lane) +
    (lane.reviewHits.length ? 18 : 0) +
    (getTimelineCooldownSlotCount(lane) > 0 ? TIMELINE_COOLDOWN_GAP_PX : 0) +
    Math.max(0, Number(slot) || 0) *
      (TIMELINE_COOLDOWN_HEIGHT_PX + TIMELINE_EFFECT_INTERVAL_GAP_PX)
  );
}

function getTimelineCooldownAreaBottom(lane) {
  const slotCount = getTimelineCooldownSlotCount(lane);
  if (slotCount === 0) return getTimelineCooldownTop(lane);
  return (
    getTimelineCooldownTop(lane, 0) +
    slotCount * TIMELINE_COOLDOWN_HEIGHT_PX +
    Math.max(0, slotCount - 1) * TIMELINE_EFFECT_INTERVAL_GAP_PX
  );
}

function isEmptyCompactKiboLane(lane) {
  return Boolean(
    lane?.kind === 'actor-kibo' &&
    !lane.identity?.kiboId &&
    !(lane.actions?.length > 0) &&
    !(lane.reviewHits?.length > 0)
  );
}

const cnExpandedLaneLayout = computed(() => {
  if (!props.compactPlanning || !props.cnCurvesCollapsed || props.exportMode) {
    return null;
  }
  const compact = props.cnTrackDensity === 'compact';
  const baseHero = compact ? 74 : 94;
  const baseKibo = compact ? 46 : 58;
  const emptyKibo = compact ? 32 : 36;
  const lanes = timelineLanes.value;
  let heroCount = 0;
  let equippedKiboCount = 0;
  let emptyKiboCount = 0;
  for (const lane of lanes) {
    if (lane.kind === 'actor-action') heroCount += 1;
    else if (lane.kind === 'actor-kibo') {
      if (isEmptyCompactKiboLane(lane)) emptyKiboCount += 1;
      else equippedKiboCount += 1;
    }
  }
  if (heroCount === 0 && equippedKiboCount === 0) return null;

  const baseTotal = heroCount * baseHero + equippedKiboCount * baseKibo + emptyKiboCount * emptyKibo;
  const measuredHeight = Number(slotViewportHeight.value) || 0;
  if (measuredHeight <= 0) {
    return {
      expanded: true,
      heroHeight: compact ? 106 : 138,
      equippedKiboHeight: compact ? 64 : 78,
      emptyKiboHeight: emptyKibo,
    };
  }

  const available = Math.max(0, Math.floor(measuredHeight) - 1);
  const extra = available - baseTotal;
  if (extra <= 6) {
    return null;
  }

  const maxHero = compact ? 224 : 240;
  const maxKibo = compact ? 128 : 136;
  const heroWeight = 2;
  const kiboWeight = 1;
  const totalWeight = heroCount * heroWeight + equippedKiboCount * kiboWeight;
  if (totalWeight <= 0) return null;

  let heroHeight = Math.min(maxHero, baseHero + Math.floor((extra * heroWeight) / totalWeight));
  let equippedKiboHeight = Math.min(maxKibo, baseKibo + Math.floor((extra * kiboWeight) / totalWeight));
  let remaining = available - (heroCount * heroHeight + equippedKiboCount * equippedKiboHeight + emptyKiboCount * emptyKibo);
  if (remaining > 0 && heroCount > 0 && heroHeight < maxHero) {
    const addPerHero = Math.min(maxHero - heroHeight, Math.floor(remaining / heroCount));
    heroHeight += addPerHero;
    remaining -= addPerHero * heroCount;
  }
  if (remaining > 0 && equippedKiboCount > 0 && equippedKiboHeight < maxKibo) {
    const addPerKibo = Math.min(maxKibo - equippedKiboHeight, Math.floor(remaining / equippedKiboCount));
    equippedKiboHeight += addPerKibo;
  }
  if (heroHeight <= baseHero && equippedKiboHeight <= baseKibo) {
    return null;
  }
  return {
    expanded: true,
    heroHeight,
    equippedKiboHeight,
    emptyKiboHeight: emptyKibo,
  };
});

function getTimelineLaneHeight(lane) {
  if (props.compactPlanning) {
    const expanded = cnExpandedLaneLayout.value;
    if (expanded) {
      if (lane.kind === 'actor-action') return expanded.heroHeight;
      if (lane.kind === 'actor-kibo') {
        return isEmptyCompactKiboLane(lane) ? expanded.emptyKiboHeight : expanded.equippedKiboHeight;
      }
    }
    const compact = props.cnTrackDensity === 'compact';
    if (lane.kind === 'actor-action') return compact ? 74 : 94;
    if (lane.kind === 'actor-kibo') {
      if (isEmptyCompactKiboLane(lane)) return compact ? 32 : 36;
      return compact ? 46 : 58;
    }
  }
  const base = getTimelineMinimumLaneHeight(lane);
  if (!props.compactPlanning || props.planningReview) return base;
  return Math.max(base, Math.floor(slotHeightUnit.value * (lane.type === 'actor' ? 2 : 1)));
}

const slotHeightUnit = computed(() => {
  if (!props.timelineTopology?.teamSlots || !slotViewportHeight.value) return 0;
  const lanes = timelineLanes.value;
  const viewport = timelineViewportRef.value;
  const scrollbar = viewport ? viewport.offsetHeight - viewport.clientHeight : 0;
  let available = slotViewportHeight.value - scrollbar - 22 - lanes.length * TIMELINE_LANE_GAP_PX;
  let weight = props.timelineTopology.teamSlots.length * 3;
  // Share each pair 2:1. Reserve rows that need more room for their contents first.
  const sizes = lanes.map(lane => ({ min: getTimelineMinimumLaneHeight(lane), weight: lane.type === 'actor' ? 2 : 1 }));
  sizes.sort((a, b) => b.min / b.weight - a.min / a.weight);
  for (const row of sizes) {
    if (available / weight >= row.min / row.weight) return available / weight;
    available -= row.min;
    weight -= row.weight;
  }
  return 0;
});

function getTimelineMinimumLaneHeight(lane) {
  if (lane.kind === 'tuning-mark-curve') {
    return TIMELINE_TUNING_MARK_LANE_HEIGHT_PX;
  }
  if (lane.kind === 'tuning-mark-empty') {
    return TIMELINE_TUNING_MARK_EMPTY_HEIGHT_PX;
  }
  if (lane.type === 'curve') return props.compactPlanning ? 36 : TIMELINE_CURVE_LANE_HEIGHT_PX;
  if (props.compactPlanning && !props.planningReview && lane.type === 'actor' &&
      !lane.actions.length && !lane.effectIntervals.length && !lane.cooldownWindows.length) return 64;
  if (lane.type === 'kibo' && !lane.actions.length && !lane.reviewHits.length &&
      !lane.effectIntervals.length && !lane.cooldownWindows.length) {
    return props.compactPlanning ? 44 : TIMELINE_EMPTY_KIBO_LANE_HEIGHT_PX;
  }
  if (props.compactPlanning) return Math.max(88, getTimelineDataTop(lane) + 10);
  return Math.max(
    lane.kind === 'actor-action'
      ? TIMELINE_ACTOR_LANE_MIN_HEIGHT_PX
      : TIMELINE_LANE_MIN_HEIGHT_PX,
    getTimelineDataTop(lane) + 24
  );
}

function getTimelineActionSlotCount(lane) {
  return Math.max(1, Number(lane?.actionSlotCount) || 1);
}

function getTimelineEffectSlotCount(lane) {
  return Math.max(0, Number(lane?.effectSlotCount) || 0);
}

function getTimelineCooldownSlotCount(lane) {
  return Math.max(0, Number(lane?.cooldownSlotCount) || 0);
}

function createTimelineActionLayout(actions) {
  if(props.planningMode)return {actions:actions.map(action=>({...action,timelineSlot:0})),slotCount:1};
  const slotEndTimes = [];
  const slotByActionId = new Map();
  const sortedActions = timelineBlockActions({ actions }).sort(
    compareTimelineActionStart
  );

  sortedActions.forEach(action => {
    const startMs = Number(action.startMs) || 0;
    const endMs = startMs + getTimelineActionLayoutDurationMs(action);
    const slotIndex = findAvailableTimelineActionSlot(slotEndTimes, startMs);
    slotEndTimes[slotIndex] = endMs;
    slotByActionId.set(action.id, slotIndex);
  });

  return {
    actions: actions.map(action => ({
      ...action,
      timelineSlot: slotByActionId.get(action.id) ?? 0,
    })),
    slotCount: Math.max(1, slotEndTimes.length),
  };
}

function timelineBlockActions(lane) {
  return (lane?.actions ?? []).filter(action => action.type !== 'switch');
}

function timelineSwitchEvents(lane) {
  return (lane?.actions ?? []).filter(action => action.type === 'switch');
}

function createTimelineEffectLayout(intervals) {
  const slotEndTimes = [];
  const slotByInterval = new Map();
  const sortedIntervals = [...intervals].sort(
    (left, right) =>
      (Number(left.startMs) || 0) - (Number(right.startMs) || 0) ||
      (Number(left.endMs) || 0) - (Number(right.endMs) || 0) ||
      String(left.intervalId).localeCompare(String(right.intervalId))
  );

  sortedIntervals.forEach(interval => {
    const startMs = Number(interval.startMs) || 0;
    const endMs =
      startMs +
      Math.max(
        Number(interval.durationMs) || 0,
        interval.reviewId ? 0 : props.durationMs * 0.015,
        interval.reviewId ? 0 : WORKBENCH_FRAME_MS
      );
    const slotIndex = findAvailableTimelineActionSlot(slotEndTimes, startMs);
    slotEndTimes[slotIndex] = endMs;
    slotByInterval.set(interval, slotIndex);
  });

  return {
    intervals: intervals.map((interval, index) => ({
      ...interval,
      timelineLayoutKey: `${interval.intervalId || interval.instanceKey || 'effect'}|${index}`,
      timelineSlot: slotByInterval.get(interval) ?? 0,
    })),
    slotCount: slotEndTimes.length,
  };
}

function createTimelineCooldownLayout(windows) {
  const slotEndTimes = [];
  const slotByWindow = new Map();
  const sortedWindows = [...windows].sort(
    (left, right) =>
      (Number(left.startMs) || 0) - (Number(right.startMs) || 0) ||
      (Number(left.endMs) || 0) - (Number(right.endMs) || 0) ||
      String(left.windowId).localeCompare(String(right.windowId))
  );

  sortedWindows.forEach(window => {
    const startMs = Number(window.startMs) || 0;
    const endMs =
      startMs +
      Math.max(
        Number(window.durationMs) || Number(window.endMs) - startMs || 0,
        window.reviewId ? 0 : props.durationMs * 0.005,
        window.reviewId ? 0 : WORKBENCH_FRAME_MS
      );
    const slotIndex = findAvailableTimelineActionSlot(slotEndTimes, startMs);
    slotEndTimes[slotIndex] = endMs;
    slotByWindow.set(window, slotIndex);
  });

  return {
    windows: windows.map(window => ({
      ...window,
      cooldownSlot: slotByWindow.get(window) ?? 0,
    })),
    slotCount: slotEndTimes.length,
  };
}

function getTimelineActionLayoutDurationMs(action) {
  if (action?.type === 'switch') return 0;
  return Math.max(
    MIN_ACTION_DURATION_MS,
    resolveTimelineActionDurationMs(action)
  );
}

function compareTimelineActionStart(left, right) {
  return (
    (Number(left.startMs) || 0) - (Number(right.startMs) || 0) ||
    (Number(left.durationMs) || 0) - (Number(right.durationMs) || 0) ||
    String(left.id).localeCompare(String(right.id))
  );
}

function findAvailableTimelineActionSlot(slotEndTimes, startMs) {
  const index = slotEndTimes.findIndex(endMs => startMs >= endMs - 0.001);
  return index >= 0 ? index : slotEndTimes.length;
}

function actionIconComponent(action) {
  return ACTION_ICON_COMPONENTS[action?.type] ?? Lightning;
}

const cnCrowdedLeftActionIds = computed(() => {
  const ids = new Set();
  if (!props.compactPlanning || !props.durationMs) return ids;
  const trackWidthPx = Number(timelineTrackWidthPx.value);
  const scalePxPerMs =
    Number.isFinite(trackWidthPx) && trackWidthPx > 0
      ? trackWidthPx / Math.max(1, Number(props.durationMs) || 1)
      : (WORKBENCH_TIMELINE_BASE_PIXELS_PER_SECOND * timelineZoom.value) / 1000;
  if (!(scalePxPerMs > 0)) return ids;
  for (const lane of timelineLanes.value) {
    const blocks = timelineBlockActions(lane)
      .filter(action => resolveTimelineActionDisplayDurationMs(action) > 0)
      .sort(compareTimelineActionStart);
    const maxRightBySlot = new Map();
    const innerTrackWidthPx = Math.max(
      1,
      (Number.isFinite(trackWidthPx) && trackWidthPx > 0
        ? trackWidthPx
        : scalePxPerMs * Math.max(1, Number(props.durationMs) || 1)) - 2
    );
    for (const action of blocks) {
      const slot = action.timelineSlot ?? 0;
      const startMs = Math.max(0, Number(action.startMs) || 0);
      const leftPercent = clampPercent((startMs / Math.max(1, Number(props.durationMs) || 1)) * 100);
      const leftPx = isCnCompactActionEndClamped(leftPercent)
        ? Math.max(0, innerTrackWidthPx - CN_COMPACT_ACTION_MIN_WIDTH_PX)
        : startMs * scalePxPerMs;
      const propWidthPx = resolveCnActionRenderedWidthPx(action);
      const visualWidthPx = Math.max(CN_COMPACT_ACTION_MIN_WIDTH_PX, propWidthPx);
      const prevRightPx = maxRightBySlot.get(slot);
      if (prevRightPx !== undefined && leftPx < prevRightPx + 0.5) {
        ids.add(action.id);
      }
      maxRightBySlot.set(slot, Math.max(prevRightPx ?? -Infinity, leftPx + visualWidthPx));
    }
  }
  return ids;
});

function resolveCnActionRenderedWidthPx(action) {
  const startMs = Math.max(0, Number(action?.startMs ?? 0));
  const displayMs = Math.max(0, resolveTimelineActionDisplayDurationMs(action));
  const timelineDuration = Math.max(1, Number(props.durationMs ?? 1));
  const clampedEndMs = Math.min(timelineDuration, startMs + displayMs);
  const effectiveMs = Math.max(0, clampedEndMs - startMs);
  const trackWidthPx = Number(timelineTrackWidthPx.value);
  if (Number.isFinite(trackWidthPx) && trackWidthPx > 0) {
    return (effectiveMs / timelineDuration) * trackWidthPx;
  }
  return (effectiveMs / 1000) * WORKBENCH_TIMELINE_BASE_PIXELS_PER_SECOND * timelineZoom.value;
}

function resolveCnActionFormPresentation(action) {
  if (!props.planningMode) return null;
  const display = action?.display;
  const variantKey = display?.variantKey ?? null;
  if (!variantKey || variantKey === 'normal') return null;

  const hasDiagBadge = Boolean(resolveCnActionDiagnostic(action));
  const hasDamageWarning = Boolean(
    !hasDiagBadge &&
    action.timing?.status === 'computed' &&
    !action.displayTimingPending &&
    action.completion?.status === 'damage-interrupted'
  );
  const renderedWidthPx = resolveCnActionRenderedWidthPx(action);
  const availableWidthPx = Math.max(0, renderedWidthPx - (hasDiagBadge ? 18 : hasDamageWarning ? 10 : 2));
  const singleBadgeMinAvailablePx = hasDamageWarning ? 22 : 31;
  const enhancedNormalBadgeMinAvailablePx = hasDamageWarning ? 26 : 36;
  const ultraNarrow = renderedWidthPx < 10;
  const topMarkPlacement = !hasDamageWarning
    ? 'top'
    : (availableWidthPx < 10 ? 'below-warning' : 'beside-warning');

  if (variantKey === 'heavy') {
    const heavyLabel = (action.sourceTriggeredFragment && action.display?.variantName)
      ? '重击'
      : (action.timelineName ?? '重击');
    if (availableWidthPx >= 36) return { badgeText: '', badgeTone: '', labelText: heavyLabel, topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= 10) return { badgeText: '', badgeTone: '', labelText: 'H', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    return { badgeText: '', badgeTone: '', labelText: '', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
  }
  if (variantKey === 'special-heavy') {
    const badge = display.badge || '特';
    if (availableWidthPx >= 44) return { badgeText: badge, badgeTone: 'outlined', labelText: '重击', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= singleBadgeMinAvailablePx) return { badgeText: badge, badgeTone: 'outlined', labelText: 'H', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= 10) return { badgeText: '', badgeTone: '', labelText: 'H', topMark: 'dot', topTicks: 0, topMarkPlacement, ultraNarrow };
    return { badgeText: '', badgeTone: '', labelText: '', topMark: 'dot', topTicks: 0, topMarkPlacement, ultraNarrow };
  }
  if (variantKey === 'enhanced-heavy') {
    const badge = display.badge || '强';
    if (availableWidthPx >= 44) return { badgeText: badge, badgeTone: 'solid', labelText: '重击', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= singleBadgeMinAvailablePx) return { badgeText: badge, badgeTone: 'solid', labelText: 'H', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= 10) return { badgeText: '', badgeTone: '', labelText: 'H', topMark: 'bar', topTicks: 0, topMarkPlacement, ultraNarrow };
    return { badgeText: '', badgeTone: '', labelText: '', topMark: 'bar', topTicks: 0, topMarkPlacement, ultraNarrow };
  }
  if (variantKey === 'enhanced-special-heavy') {
    const badge = display.badge || '强特';
    if (availableWidthPx >= 54) return { badgeText: badge, badgeTone: 'solid', labelText: '重击', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= 34) return { badgeText: badge, badgeTone: 'solid', labelText: 'H', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= singleBadgeMinAvailablePx) return { badgeText: '特', badgeTone: 'solid', labelText: 'H', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= 10) return { badgeText: '', badgeTone: '', labelText: 'H', topMark: 'dot-bar', topTicks: 0, topMarkPlacement, ultraNarrow };
    return { badgeText: '', badgeTone: '', labelText: '', topMark: 'dot-bar', topTicks: 0, topMarkPlacement, ultraNarrow };
  }
  if (variantKey === 'brave-spear') {
    const badge = display.badge || '勇';
    if (availableWidthPx >= 54) return { badgeText: badge, badgeTone: 'solid', labelText: '投枪', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= singleBadgeMinAvailablePx) return { badgeText: badge, badgeTone: 'solid', labelText: 'H', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= 10) return { badgeText: '', badgeTone: '', labelText: 'H', topMark: 'bar', topTicks: 0, topMarkPlacement, ultraNarrow };
    return { badgeText: '', badgeTone: '', labelText: '', topMark: 'bar', topTicks: 0, topMarkPlacement, ultraNarrow };
  }
  if (variantKey === 'heavy-thrust') {
    if (availableWidthPx >= 44) return { badgeText: '', badgeTone: '', labelText: '突刺', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= 36) return { badgeText: '', badgeTone: '', labelText: '重击', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= 10) return { badgeText: '', badgeTone: '', labelText: 'H', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    return { badgeText: '', badgeTone: '', labelText: '', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
  }
  if (variantKey === 'enhanced-normal') {
    const stage = Math.max(1, Math.min(3, Number(display.stage) || 1));
    const badge = display.badge || `强${stage}`;
    if (availableWidthPx >= 50) return { badgeText: badge, badgeTone: 'solid', labelText: '普攻', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= enhancedNormalBadgeMinAvailablePx) return { badgeText: badge, badgeTone: 'solid', labelText: 'A', topMark: '', topTicks: 0, topMarkPlacement, ultraNarrow };
    if (availableWidthPx >= 10) return { badgeText: '', badgeTone: '', labelText: 'A', topMark: 'ticks', topTicks: stage, topMarkPlacement, ultraNarrow };
    return { badgeText: '', badgeTone: '', labelText: '', topMark: 'ticks', topTicks: stage, topMarkPlacement, ultraNarrow };
  }
  return null;
}

function actionLabel(action) {
  if (props.planningMode) {
    const width = resolveCnActionRenderedWidthPx(action);
    const hasDiagBadge = Boolean(resolveCnActionDiagnostic(action));
    const hasDamageWarning = Boolean(
      !hasDiagBadge &&
      action.timing?.status === 'computed' &&
      !action.displayTimingPending &&
      action.completion?.status === 'damage-interrupted'
    );
    const availableWidth = Math.max(0, width - (hasDiagBadge ? 18 : hasDamageWarning ? 10 : 2));
    if (availableWidth < 10) return '';
    const derivedLabel = resolveCnDodgeAttackPresentation(action) ?? resolveCnPublicBetaDerivedActionLabel(action);
    const rawName =
      derivedLabel?.variantName ??
      (action.sourceTriggeredFragment && action.display?.variantName
        ? action.display.variantName
        : (action.timelineName ?? action.name));
    const name = isCnDeveloperPlaceholderName(rawName)
      ? (derivedLabel?.standardName ?? action.shortName ?? '动作')
      : rawName;
    if (availableWidth >= name.length * 12 + 12) return name;
    const rawShort = derivedLabel?.shortName ?? action.shortName ?? name;
    const short = isCnDeveloperPlaceholderName(rawShort) ? (derivedLabel?.standardName ?? '技') : rawShort;
    const netContentWidth = Math.max(0, width - (hasDiagBadge ? 18 : hasDamageWarning ? 12 : 4));
    const normalSubMatch = /^A(\d+)-(\d+)$/.exec(String(short));
    if (normalSubMatch) {
      if (netContentWidth < 14) return normalSubMatch[1];
      if (netContentWidth < 24) return `${normalSubMatch[1]}-${normalSubMatch[2]}`;
      return short;
    }
    const normalSeqMatch = /^A(\d+)$/.exec(String(short));
    if (normalSeqMatch && netContentWidth < 16) {
      return normalSeqMatch[1].length === 1 ? normalSeqMatch[1] : 'A';
    }
    return short;
  }
  if (action.attackSequenceIndex != null) {
    return action.attackInput?.label ?? `A${action.attackSequenceIndex}`;
  }
  if (action.type === 'switch') {
    return `${action.name} -> ${action.targetActor?.name ?? '目标'}`;
  }
  return (
    resolveTimelineActionRuntimeIdentity(action).name ??
    resolveWorkbenchActionVisualIdentity(action).name
  );
}

const LEGACY_COMPACT_TIMELINE_NOTES = new Set([
  '等待核心计算实际占轴',
  '上次计算占轴，当前编辑待重算',
  '本次核心主技能占轴；独立尾段另行结算',
  '该角色接入中的参考占轴，完整机制尚未验收',
]);

function resolveCnActionDiagnostic(action) {
  if (!action || !props.cnActionDiagnosticsById) return null;
  if (action.sourceTriggeredFragment && !action.pairedJointAttack) return null;
  const mapOrObj = props.cnActionDiagnosticsById;
  const rootId = planningEditActionId(action);
  if (mapOrObj instanceof Map) {
    return mapOrObj.get(rootId) ?? mapOrObj.get(action.id) ?? null;
  }
  if (typeof mapOrObj === 'object') {
    return mapOrObj[rootId] ?? mapOrObj[action.id] ?? null;
  }
  return null;
}

function isCnActionTimingPending(action) {
  if (!props.planningMode) return false;
  if (resolveCnActionDiagnostic(action)) return false;
  if (props.compactPlanning) {
    const hasStaticDisplay =
      resolveTimelineActionDisplayDurationMs(action) > 0 ||
      Number(action?.optimalDisplayCutoffMs) > 0 ||
      action?.provisionalDerived === true;
    if (hasStaticDisplay) return false;
  }
  return !['computed', 'observed'].includes(action.timing?.status) || Boolean(action.displayTimingPending);
}

function resolveCnActionEffectSafeCatalogMeta(action) {
  if (!action || action.type !== 'skill') return null;
  const charId = Number(
    action.actorCharacterId ?? (/^actor-(\d+)$/.exec(String(action.actorId ?? ''))?.[1] ?? NaN)
  );
  const skillId = Number(action.inputSkillId ?? action.skillId);
  if (!Number.isSafeInteger(charId) || !Number.isSafeInteger(skillId)) return null;
  const entry = lookupCnStaticHandoffEntry({
    sourceSnapshotId: props.cnPlanningSourceSnapshotId || undefined,
    characterId: charId,
    skillId,
    controlId: action.mainLifecycle?.controlId != null ? Number(action.mainLifecycle.controlId) : undefined,
    formIndex: action.mainLifecycle?.formIndex ?? 0,
    actionKind: action.inputActionKind ?? action.actionKind,
    sourceContext: action.sourceHandoffContext,
  });
  if (!entry || entry.bestCutoffDeltaMs != null) return null;
  const effectTransitions = Object.entries(entry.transitions ?? {}).filter(
    ([, t]) => Number.isFinite(t?.effectSafeDeltaMs) && Array.isArray(t?.preservedEffects) && t.preservedEffects.length > 0
  );
  if (!effectTransitions.length) return null;
  return { entry, effectTransitions };
}

function actionDetail(action) {
  if (props.planningMode) {
    const shownMs = resolveTimelineActionDisplayDurationMs(action);
    const fullMs = Number.isFinite(action.optimalDisplayNaturalDurationMs)
      ? action.optimalDisplayNaturalDurationMs
      : (Number.isFinite(action.sourceDurationMs) ? action.sourceDurationMs : action.durationMs);
    const cutoffApplied = Number.isFinite(action.optimalDisplayCutoffMs) &&
      Number.isFinite(fullMs) &&
      shownMs > 0 &&
      shownMs === action.optimalDisplayCutoffMs &&
      fullMs > shownMs;
    const cutoffText = cutoffApplied
      ? `占轴 ${(shownMs / 1000).toFixed(2)}s（最佳衔接）· 完整收招 ${(fullMs / 1000).toFixed(2)}s`
      : null;
    const effectSafeMeta = !cutoffApplied ? resolveCnActionEffectSafeCatalogMeta(action) : null;
    const resourceBlocked = Boolean(
      action.timingWarning && /(?:能量不足|资源不足|SP|冷却)/iu.test(String(action.timingWarning))
    );
    if (props.compactPlanning) {
      if (action.timing?.status === 'observed') {
        const observedLabel =
          action.completion?.label ??
          (action.sourceDurationMs == null ? '停止时刻待确认' : '记录到技能停止');
        if (action.sourceDurationMs == null || !(shownMs > 0)) {
          return observedLabel;
        }
        return `${Number((shownMs / 1000).toFixed(3))}秒 · ${observedLabel}`;
      }
      const unverifiedHandoff = Boolean(
        !cutoffApplied &&
        !effectSafeMeta &&
        (action.handoffVerification === 'unverified-derived-handoff' ||
          (action.provisionalDerived && action.optimalDisplayCutoffMs == null && Number.isFinite(action.optimalDisplayNaturalDurationMs)))
      );
      const isSettled = action.timing?.status === 'computed' && !action.displayTimingPending;
      if (resourceBlocked) {
        return shownMs > 0
          ? `${Number((shownMs / 1000).toFixed(3))}秒 · 资源不足 · ${action.timingWarning}`
          : `资源不足 · ${action.timingWarning}`;
      }
      if (isSettled) {
        const statusText = action.completion?.label ?? '已结算';
        if (cutoffText) return `${cutoffText} · ${statusText} · 不丢伤最佳衔接`;
        if (effectSafeMeta) {
          return `${Number((shownMs / 1000).toFixed(3))}秒 · 保效果最佳衔接 · ${statusText}`;
        }
        if (unverifiedHandoff && action.completion?.status !== 'damage-interrupted') {
          return `${Number((shownMs / 1000).toFixed(3))}秒 · 自然结束 · 保伤待核`;
        }
        return `${Number((shownMs / 1000).toFixed(3))}秒 · ${statusText}`;
      }
      if (cutoffText) return `${cutoffText} · 静态预估 · 不丢伤最佳衔接`;
      if (effectSafeMeta) {
        return shownMs > 0
          ? `${Number((shownMs / 1000).toFixed(3))}秒 · 保效果最佳衔接 · 静态预估`
          : '保效果最佳衔接 · 静态预估';
      }
      if (unverifiedHandoff) {
        return shownMs > 0
          ? `${Number((shownMs / 1000).toFixed(3))}秒 · 自然结束 · 保伤待核`
          : '自然结束 · 保伤待核';
      }
      if (shownMs > 0) return `${Number((shownMs / 1000).toFixed(3))}秒 · 静态预估`;
      return '静态预估';
    }
    if (action.displayTimingPending) {
      return cutoffText ? `${cutoffText} · 待确认` : `预览 ${Number((shownMs / 1000).toFixed(3))}秒 · 待确认`;
    }
    if (action.timing?.status === 'pending') {
      return cutoffText ? `${cutoffText} · 等待计算占轴` : '等待计算占轴';
    }
    const statusText = action.timing?.status === 'stale' ? '待重算' : (action.completion?.label ?? '结束类型待确认');
    return cutoffText
      ? `${cutoffText} · ${statusText}`
      : `${Number((shownMs / 1000).toFixed(3))}秒 · ${statusText}`;
  }
  if (action.type === 'skill' || action.type === 'kiboEvent') {
    const identity = resolveWorkbenchActionVisualIdentity(action);
    const durationFrames = msToFrame(resolveTimelineActionDurationMs(action));
    const { executionLabel } = resolveTimelineActionRuntimeIdentity(action);
    const triggerLabel = isSwitchTriggeredDerivedAction(action)
      ? action.switchTriggerBinding?.triggerPhase === 'on-enter'
        ? '入场触发'
        : '退场触发'
      : null;
    return [
      triggerLabel,
      action.attackInput?.semanticName ?? identity.typeLabel,
      `${durationFrames}F`,
      executionLabel,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (action.type === 'resource') {
    return `${String(action.resource ?? 'sp').toUpperCase()} ${formatSigned(action.change)}`;
  }
  if (action.type === 'enemyEvent') {
    return `${action.eventType ?? '事件'} · ${formatFrameTime(action.durationMs ?? 0)}`;
  }
  if (action.type === 'switch') {
    return formatFrameTime(action.durationMs ?? 0);
  }
  return action.note ?? '';
}

function getActionReadiness(action) {
  if (props.planningMode) {
    const diag = resolveCnActionDiagnostic(action);
    const blocked = Boolean(action.timingWarning) || planningConflictIds.value.has(planningEditActionId(action)) || diag?.severity === 'rejected';
    return {status:blocked?'blocked':diag?.severity==='uncertain'?'unverified':action.timing?.status==='computed'?'ready':'unverified',executable:!blocked&&diag?.severity!=='uncertain'&&action.timing?.status==='computed'};
  }
  return (
    readinessByActionId.value.get(action?.id) ?? {
      status: 'ready',
      executable: true,
    }
  );
}

function resolveCnActionOriginSummary(action) {
  if (action?.switchRole === 'exit' || action?.origin?.kind === 'switch-exit') return '来源：切人退场星携';
  if (action?.switchRole === 'entry' || action?.origin?.kind === 'switch-entry') return '来源：切人入场星携';
  if (action?.type === 'kiboEvent' || action?.origin?.field === 'petCommand') return '来源：奇波特技';
  if (action?.sourceTriggeredFragment || action?.derivedFromActionId != null) return '来源：自动派生';
  return '来源：手动输入';
}

function formatTimelineActionTitle(action) {
  if (props.planningMode) {
    const actor = props.actors.find(item => item.id === action.actorId || item.actorId === action.actorId || item.characterId === action.actorId);
    const actorName = actor?.displayName ?? actor?.name ?? null;
    const dodgeAtk = resolveCnDodgeAttackPresentation(action, { report: props.cnPlanningReport });
    const perfectParry = resolveCnPerfectParryPresentation(action);
    const derivedLabel = dodgeAtk ?? resolveCnPublicBetaDerivedActionLabel(action);
    const rawPrimary = derivedLabel?.variantName ?? action.display?.variantName ?? action.name;
    const primaryName = isCnDeveloperPlaceholderName(rawPrimary)
      ? (derivedLabel?.variantName ?? derivedLabel?.standardName ?? action.timelineName ?? '动作')
      : rawPrimary;
    const rawFlavor = action.flavorName ?? '';
    const candidateFlavor =
      dodgeAtk?.nativeSkillHint ||
      (!isCnDeveloperPlaceholderName(derivedLabel?.familyName) && derivedLabel?.familyName) ||
      (!isCnDeveloperPlaceholderName(rawFlavor) && rawFlavor) ||
      (!isCnDeveloperPlaceholderName(action.display?.familyName) && action.display?.familyName) ||
      '';
    const familyName = (derivedLabel?.variantName || action.display?.variantName)
      ? (candidateFlavor && candidateFlavor !== primaryName ? candidateFlavor : null)
      : (!isCnDeveloperPlaceholderName(rawFlavor) && rawFlavor !== primaryName ? rawFlavor : null);
    const startText = Number.isFinite(Number(action.startMs)) ? `起点 ${(Number(action.startMs) / 1000).toFixed(2)}s` : null;
    const diag = resolveCnActionDiagnostic(action);
    const diagRelatedNames = diag && Array.isArray(diag.relatedActionIds)
      ? diag.relatedActionIds
          .map(relId => props.actions.find(item => item.id === relId))
          .filter(Boolean)
          .map(rel => rel.display?.variantName ?? rel.timelineName ?? rel.name ?? '')
          .filter(Boolean)
      : [];
    const diagText = diag ? formatCnActionDiagnosticText(diag, { relatedActionNames: diagRelatedNames }).summary : null;
    const displayNote =
      props.compactPlanning && LEGACY_COMPACT_TIMELINE_NOTES.has(String(action.note ?? '').trim())
        ? null
        : action.note;
    return [
      diagText,
      actorName,
      primaryName,
      action.dodgePreservedContinuation && action.shortName && !String(primaryName).includes(action.shortName)
        ? action.shortName
        : null,
      familyName,
      action.dodgePreservedContinuation ? '闪避保段续接' : null,
      startText,
      actionDetail(action),
      perfectParry?.noticeText ?? null,
      resolveCnActionOriginSummary(action),
      action.timing?.status === 'computed' && !action.displayTimingPending ? action.completion?.detail : null,
      displayNote,
    ].filter(Boolean).join(' · ');
  }
  const readiness = getActionReadiness(action);
  const { name, executionLabel } = resolveTimelineActionRuntimeIdentity(action);
  const status =
    readiness.status === 'blocked'
      ? '不可执行'
      : readiness.status === 'ready-with-unresolved-conditions'
        ? '条件待确认'
        : '可执行';
  const derived = isSwitchTriggeredDerivedAction(action)
    ? '切人自动派生 · 只读'
    : null;
  return [name ?? action.id, executionLabel, derived, status]
    .filter(Boolean)
    .join(' · ');
}

function resolveTimelineActionRuntimeIdentity(action) {
  const binding = resolveVerifiedActionRuntimeResolution(
    props.verifiedCombatRuntime,
    action.id
  )?.actionBinding;
  const selection =
    props.verifiedCombatRuntime?.specialResourceRuntime?.selectionByActionId?.get?.(
      action.id
    ) ?? null;
  const selectedInputOption = selection?.inputSelector?.options?.find(
    option => option.selectorIdentity === selection?.selectedInputIdentity
  );
  const controlSkillId =
    binding?.executionControlSkillId ?? binding?.controlSkillId;
  return {
    name:
      action.runtimeSemanticName ??
      action.attackInput?.semanticName ??
      selectedInputOption?.label ??
      selection?.semanticName ??
      binding?.semanticName ??
      action.name,
    executionLabel:
      controlSkillId == null
        ? null
        : `control ${controlSkillId}/sub${binding?.selectedSubSkillIndex ?? 0}`,
  };
}

function formatCooldownWindowTitle(window) {
  if (window.reviewId) return `${window.actionName} · ${window.startMs / 1000}–${window.endMs / 1000} 秒${window.closed ? '' : ' · 轴末仍在恢复'}`;
  return `${window.actionName} · CD ${msToFrame(window.startMs)}F-${msToFrame(window.endMs)}F · ${formatCooldownWindowStatus(window)} · 槽位 ${window.chargeIndex + 1}/${window.cooldownCount}`;
}

function formatCooldownWindowStatus(window) {
  if (window.reviewId) return window.closed ? '' : '恢复中';
  if (window.trackingStatus === 'applied-to-readiness') return '就绪生效';
  return window.trackingStatus ? '追踪' : 'CD';
}

function resolveActionLaneId(action) {
  return resolveTimelineActionLaneId(
    action,
    actorLaneIds.value,
    kiboLaneIdByActorId.value
  );
}

const planningConflictMarkers = computed(() => {
  const lanes = new Map();
  for (const action of props.planningConflicts) {
    const laneId = resolveActionLaneId(action);
    if (!lanes.has(laneId)) lanes.set(laneId, new Map());
    const groups = lanes.get(laneId);
    if (!groups.has(action.startMs)) groups.set(action.startMs, []);
    groups.get(action.startMs).push(action);
  }
  return lanes;
});

function conflictMarkerTitle(start, group) {
  const reasons = group.map(action => `${action.timelineName ?? action.name} · ${action.timingWarningReason}`);
  return `${(start / 1000).toFixed(2)} 秒 · ${reasons.join('；')}`;
}

function selectConflictMarker(event, group) {
  const index = group.findIndex(action => action.id === props.selectedActionId);
  handleActionSelect(event, group[(index + 1) % group.length]);
}

function selectTimelineCurveNode(lane, point) {
  if (props.planningReview) {
    selectReviewPoint(point.statePointIds, point.timeMs);
    return;
  }
  if (['tuning-mark', 'special-resource'].includes(lane?.curve?.curveKind)) {
    if (point.actionId) {
      emit('select-action', { actionId: point.actionId, mode: 'replace' });
    }
    if (!props.compactPlanning) {
      emitTimelineFrame({
        frameIndex: point.frameIndex,
        timeMs: point.timeMs,
        source:
          lane.curve.curveKind === 'special-resource'
            ? 'timeline-special-resource-curve'
            : 'timeline-tuning-mark-curve',
      });
    }
    return;
  }
  selectRuntimeCurveBreakpoint(point);
}

function selectRuntimeCurveBreakpoint(point) {
  const timelineFrame = {
    frameIndex: point.frameIndex,
    timeMs: point.timeMs,
    statePointId: point.statePointId,
    source: 'timeline-runtime-curve',
  };
  if (point.statePointId) {
    emit(
      'dispatch-flow-action',
      mainFlowActionSurface.value.createRuntimeSelectionFlowAction({
        source: 'timeline-runtime-curve',
        actionId: point.actionId,
        statePointId: point.statePointId,
        payload: {
          statePointIds: point.statePointIds,
          preserveStateCurveFilters: true,
          timelineFrame,
        },
      })
    );
  }
  if (!props.compactPlanning) {
    emitTimelineFrame(timelineFrame);
  }
}

function isTimelineCurveNodeSelected(lane, point) {
  if (props.planningReview) return point.statePointIds.some(id => props.selectedReviewIds.includes(id));
  if (['tuning-mark', 'special-resource'].includes(lane?.curve?.curveKind)) {
    return Boolean(
      point.actionId &&
      point.actionId === flowSelectedActionId.value &&
      Number(point.frameIndex) === Number(timelineCursor.value.frameIndex)
    );
  }
  return point.statePointIds.includes(flowSelectedStateCurvePointId.value);
}

function buildCnHitSelectionKey(item) {
  const snapIdx = item?.snapshotIndex ?? item?.selection?.snapshotIndex ?? '';
  const hitKey = item?.hitKey ?? item?.selection?.hitKey ?? item?.id ?? '';
  const targetId = item?.targetId ?? item?.selection?.targetId ?? '';
  return `${snapIdx}|${hitKey}|${targetId}`;
}

function buildCnActionHitOrdinalMap(rawHits) {
  const byAction = new Map();
  let seq = 0;
  for (const hit of rawHits ?? []) {
    if (!hit) continue;
    const aid = hit.actionId != null ? String(hit.actionId).trim() : '';
    if (!aid) continue;
    const selKey = buildCnHitSelectionKey(hit);
    const bucket = byAction.get(aid) ?? { seen: new Set(), items: [] };
    if (bucket.seen.has(selKey)) continue;
    bucket.seen.add(selKey);
    const rawSnap = hit.snapshotIndex ?? hit.selection?.snapshotIndex;
    const snapNum = rawSnap != null && Number.isFinite(Number(rawSnap)) ? Number(rawSnap) : null;
    bucket.items.push({
      selKey,
      hitKey: hit.hitKey ?? hit.selection?.hitKey ?? hit.id ?? null,
      timeMs: Number(hit.timeMs) || 0,
      snapNum,
      order: seq++,
    });
    byAction.set(aid, bucket);
  }
  const bySelectionKey = new Map();
  const byHitKey = new Map();
  const ambiguousHitKeys = new Set();
  for (const { items } of byAction.values()) {
    items.sort((a, b) => {
      if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
      if (a.snapNum != null && b.snapNum != null && a.snapNum !== b.snapNum) return a.snapNum - b.snapNum;
      return a.order - b.order;
    });
    items.forEach((item, index) => {
      const ordinal = index + 1;
      bySelectionKey.set(item.selKey, ordinal);
      if (item.hitKey) {
        if (byHitKey.has(item.hitKey) && byHitKey.get(item.hitKey) !== ordinal) {
          ambiguousHitKeys.add(item.hitKey);
        } else {
          byHitKey.set(item.hitKey, ordinal);
        }
      }
    });
  }
  for (const key of ambiguousHitKeys) byHitKey.delete(key);
  return { bySelectionKey, byHitKey };
}

function resolveCnActionHitOrdinal(item, ordinalMap) {
  if (Number.isSafeInteger(item?.actionHitOrdinal) && item.actionHitOrdinal > 0) {
    return item.actionHitOrdinal;
  }
  const aid = item?.actionId != null ? String(item.actionId).trim() : '';
  if (!aid || !ordinalMap) return null;
  const selKey = buildCnHitSelectionKey(item);
  if (ordinalMap.bySelectionKey.has(selKey)) {
    return ordinalMap.bySelectionKey.get(selKey);
  }
  const hitKey = item?.hitKey ?? item?.selection?.hitKey ?? item?.id ?? null;
  if (hitKey && ordinalMap.byHitKey.has(hitKey)) {
    return ordinalMap.byHitKey.get(hitKey);
  }
  return null;
}

function clusterTimelineHitMarkers(rawHits, { clusterGapMs = 10, preserveReviewIdInIds = false } = {}) {
  const sorted = [...rawHits].sort(
    (a, b) => (a.timeMs - b.timeMs) || ((Number(b.damage) || 0) - (Number(a.damage) || 0)),
  );
  const groups = [];
  for (const item of sorted) {
    const group = groups.at(-1);
    const hitId = preserveReviewIdInIds ? (item.id ?? item.hitKey) : (item.hitKey ?? item.id);
    const dmg = Number.isFinite(Number(item.damage)) && Number(item.damage) > 0 ? Number(item.damage) : 0;
    const member = {
      hitKey: item.hitKey ?? item.id ?? null,
      reviewId: item.reviewId ?? null,
      snapshotIndex: item.snapshotIndex ?? item.selection?.snapshotIndex ?? null,
      targetId: item.targetId ?? item.selection?.targetId ?? null,
      targetName: item.targetName ?? '',
      selection: item.selection ?? null,
      timeMs: item.timeMs,
      damage: item.damage != null && Number.isFinite(Number(item.damage)) ? Number(item.damage) : null,
      critical: Boolean(item.critical),
      actionId: item.actionId ?? null,
      actorId: item.actorId ?? null,
      actionHitOrdinal: Number.isSafeInteger(item.actionHitOrdinal) && item.actionHitOrdinal > 0 ? item.actionHitOrdinal : null,
      ownerName: item.ownerName ?? '',
      skillName: item.skillName ?? '',
      hitLabel: item.hitLabel ?? null,
      editFastMarker: Boolean(item.editFastMarker),
      markerOrdinal: item.markerOrdinal ?? null,
      sameTimeOrdinal: item.sameTimeOrdinal ?? null,
    };
    if (group && item.timeMs - group.timeMs <= clusterGapMs) {
      if (hitId && !group.ids.includes(hitId)) group.ids.push(hitId);
      if (item.hitKey && !group.ids.includes(item.hitKey) && !preserveReviewIdInIds) group.ids.push(item.hitKey);
      if (item.hitKey && !group.hitKeys.includes(item.hitKey)) group.hitKeys.push(item.hitKey);
      if (item.reviewId && !group.reviewIds.includes(item.reviewId)) group.reviewIds.push(item.reviewId);
      if (member.selection) group.selections.push(member.selection);
      group.members.push(member);
      group.endTimeMs = Math.max(group.endTimeMs, item.timeMs);
      group.hitCount += 1;
      if (dmg > 0) group.totalDamage = (group.totalDamage ?? 0) + dmg;
      if (dmg > group.primaryDamage) {
        group.primaryDamage = dmg;
        group.primaryHitKey = item.hitKey ?? item.id ?? group.primaryHitKey;
        group.actionId = item.actionId ?? group.actionId;
        if (item.ownerName) group.ownerName = item.ownerName;
        if (item.skillName) group.skillName = item.skillName;
      }
      if (item.hitLabel && !group.hitLabel) {
        group.hitLabel = item.hitLabel;
        if (group.primaryDamage <= 0 && item.skillName) group.skillName = item.skillName;
      }
      group.critical ||= Boolean(item.critical);
      group.isHighDamage ||= Boolean(item.isHighDamage);
      group.recordedEvent ||= Boolean(item.recordedEvent);
    } else {
      groups.push({
        timeMs: item.timeMs,
        endTimeMs: item.timeMs,
        ids: hitId ? [hitId] : [],
        hitKeys: item.hitKey ? [item.hitKey] : [],
        reviewIds: item.reviewId ? [item.reviewId] : [],
        selections: member.selection ? [member.selection] : [],
        members: [member],
        primaryHitKey: item.hitKey ?? item.id ?? null,
        primaryDamage: dmg,
        totalDamage: dmg > 0 ? dmg : null,
        hitCount: 1,
        actionId: item.actionId ?? null,
        ownerName: item.ownerName ?? '',
        skillName: item.skillName ?? '',
        hitLabel: item.hitLabel ?? null,
        critical: Boolean(item.critical),
        isHighDamage: Boolean(item.isHighDamage),
        recordedEvent: Boolean(item.recordedEvent),
      });
    }
  }
  return groups;
}

function reviewHitTitle(hit) {
  const startSec = `${(hit.timeMs / 1000).toFixed(2)}s`;
  const timeText = hit.endTimeMs > hit.timeMs
    ? `${(hit.timeMs / 1000).toFixed(2)}–${(hit.endTimeMs / 1000).toFixed(2)}s`
    : startSec;
  const ownerText = hit.ownerName || '角色';
  const rawSkillText = hit.skillName || '攻击命中';
  const skillText = hit.hitLabel && !rawSkillText.includes(hit.hitLabel)
    ? `${rawSkillText} · 含${hit.hitLabel}`
    : rawSkillText;
  const count = hit.hitCount ?? hit.ids?.length ?? 1;
  const countText = count > 1 ? `（${count} 段合并）` : '';
  if (Number.isFinite(hit.totalDamage) && hit.totalDamage > 0) {
    const damageText = Math.round(hit.totalDamage).toLocaleString('zh-CN');
    return `${timeText} · ${ownerText} · ${skillText} · ${damageText}${countText}`;
  }
  if (!hit.captured && (hit.skillName || hit.hitLabel)) {
    return `${timeText} · ${ownerText} · ${skillText}${countText}`;
  }
  const time = hit.endTimeMs > hit.timeMs ? `${hit.timeMs / 1000}–${hit.endTimeMs / 1000}` : hit.timeMs / 1000;
  return `${time} 秒 · ${hit.ids.length} ${hit.captured ? '条实战回执' : '次命中'}`;
}

function groupRecordedReviewHits(hits) {
  const gapMs = 28 * 1000 / (WORKBENCH_TIMELINE_BASE_PIXELS_PER_SECOND * timelineZoom.value);
  const groups = [];
  for (const hit of hits.sort((a, b) => a.timeMs - b.timeMs)) {
    const group = groups.at(-1);
    if (group && hit.timeMs - group.timeMs < gapMs) {
      group.ids.push(...hit.ids);
      group.endTimeMs = hit.timeMs;
      group.recordedEvent ||= hit.recordedEvent;
    } else groups.push({ ...hit, captured: true });
  }
  return groups;
}

const timeStopCurtains = computed(() => {
  if (props.cnOverlayLayers?.timeStop === false) return [];
  const trace = props.clockTrace;
  const recorded = trace?.source !== 'predicted';
  const recordedByClockStart = new Map(props.recordedPauseWindows.map(pause => [pause.startMs, pause]));
  const intervals = trace?.intervals ?? props.recordedPauseWindows.map(pause => ({
    clock: 'campaign', startElapsedMs: pause.startMs, endElapsedMs: pause.endMs,
  }));
  const names = new Map(props.timelineEntryCatalog.map(entry => [String(entry.skillId), entry.label]));
  return intervals.flatMap(interval => {
    const { clock, startElapsedMs, endElapsedMs } = interval;
    if (clock !== 'campaign' || !Number.isFinite(startElapsedMs) ||
        !Number.isFinite(endElapsedMs) || endElapsedMs <= startElapsedMs) return [];
    const recordedWindow = recorded ? recordedByClockStart.get(startElapsedMs) : null;
    const startMs = recordedWindow?.axisStartMs ?? startElapsedMs;
    const endMs = recordedWindow?.axisEndMs ?? endElapsedMs;
    const left = timeToTimelinePercent(startMs);
    const width = timeToTimelinePercent(endMs) - left;
    if (width <= 0) return [];
    const skills = new Set((interval.refs ?? []).flatMap(ref => {
      if (ref.skillId == null) return [];
      const name = props.clockSkillNames?.[ref.skillId] ?? names.get(String(ref.skillId));
      return [name || `技能 #${ref.skillId}`];
    }));
    const cause = skills.size ? [...skills].join('、')
      : interval.cause === 'world-pause' ? '战斗暂停' : '触发技能未记录';
    const source = recorded ? '实录同步停表' : '按原表 Cull 估算';
    const duration = formatStat((endElapsedMs - startElapsedMs) / 1000, 2);
    const anchor = recordedWindow?.axisStartMs != null ? ' · 按到包时刻对齐' : '';
    const livePreviewState = interval.livePreviewState ?? null;
    const previewSuffix = livePreviewState === 'estimated'
      ? ' · 拖动预估'
      : livePreviewState === 'uncertain'
        ? ' · 拖动待核'
        : '';
    const title = `${source} · ${cause} · ${formatStat(startMs / 1000)}–${formatStat(endMs / 1000)}s · 停表 ${duration}s${anchor}${previewSuffix}`;
    return [{ clockStartMs: startElapsedMs, startMs, endMs, duration, title, recorded, reviewIds: recordedWindow?.reviewIds,
      livePreviewState,
      leftPercent: left, widthPercent: width, centerPercent: left + width / 2, style: { left: `${left}%`, width: `${width}%` } }];
  });
});

const timeStopRuler = computed(() => {
  const trackWidth = Math.max(0, props.planningMode ? timelineTrackWidthPx.value
    : Math.max(timelineTrackWidthPx.value, viewportClientWidth.value));
  const gap = 3;
  let lastTextEnd = -Infinity;
  const labels = timeStopCurtains.value.toSorted((a, b) => a.centerPercent - b.centerPercent).map(pause => {
    const idealWidth = Math.max(32, 9 + (pause.duration.length + 1) * 7);
    const width = Math.min(trackWidth, idealWidth);
    const centered = trackWidth * pause.centerPercent / 100 - width / 2;
    const rightmost = Math.max(0, trackWidth - width);
    const left = Math.max(0, Math.min(rightmost, centered));
    const shiftLimit = Math.min(rightmost, left + 6);
    const fitsText = trackWidth >= idealWidth && (lastTextEnd === -Infinity || lastTextEnd + gap <= shiftLimit);
    if (fitsText) {
      const aligned = lastTextEnd === -Infinity ? left : Math.max(left, lastTextEnd + gap);
      lastTextEnd = aligned + width;
      return {
        ...pause,
        textHidden: false,
        labelStyle: { left: `${aligned}px`, width: `${width}px`, '--timestop-row': 0 },
      };
    }
    const rawLeft = trackWidth * pause.leftPercent / 100;
    const rawWidth = trackWidth * pause.widthPercent / 100;
    const barWidth = Math.min(trackWidth, Math.max(6, rawWidth));
    const barLeft = Math.max(0, Math.min(Math.max(0, trackWidth - barWidth), rawLeft));
    return {
      ...pause,
      textHidden: true,
      labelStyle: { left: `${barLeft}px`, width: `${barWidth}px`, '--timestop-row': 0 },
    };
  });
  const minReservedRows =
    props.compactPlanning && !props.exportMode && props.cnOverlayLayers?.timeStop !== false
      ? 1
      : 0;
  return { rows: labels.length > 0 ? 1 : minReservedRows, labels };
});

function selectReviewPoint(ids, timeMs) {
  emit('select-timeline-review', { ids, timeMs });
  if (!props.compactPlanning) {
    emitTimelineFrame({ timeMs, source: 'timeline-review' });
  }
}

function runtimeCurveNodeStyle(point) {
  return {
    left: `${point.xPercent}%`,
    top: `${point.yPercent}%`,
  };
}

function timelineCurveStyle(lane) {
  return lane?.curve?.color ? { color: lane.curve.color } : {};
}

function formatTimelineCurveNodeTitle(lane, point) {
  if (lane?.curve?.curveKind === 'special-resource') {
    const operationLabels = {
      gain: '获取',
      consume: '消耗',
      'set-to-capacity': '补满',
      clear: '清空',
      transform: '转化',
      'transform-remove': '退出形态',
      expire: '到期',
    };
    const operations = (point.eventKinds ?? [])
      .map(kind => operationLabels[kind] ?? kind)
      .join(' / ');
    return `${point.frameIndex}F · ${lane.curve.resourceName}${operations ? ` ${operations}` : ''} · ${formatCompactNumber(
      point.beforeValue
    )} -> ${formatCompactNumber(point.afterValue)}`;
  }
  if (lane?.curve?.curveKind !== 'tuning-mark') {
    return formatRuntimeCurveNodeTitle(point);
  }
  const kindLabels = {
    acquire: '获取',
    consume: '消耗',
    expire: '到期',
  };
  const eventText = (point.eventKinds ?? [])
    .map(kind => kindLabels[kind] ?? kind)
    .join(' / ');
  return `${point.frameIndex}F · ${lane.curve.elementName}印记${eventText ? ` ${eventText}` : ''} · ${formatCompactNumber(
    point.beforeValue
  )} -> ${formatCompactNumber(point.afterValue)}`;
}

function formatRuntimeCurveNodeTitle(point) {
  const eventText =
    point.eventCount > 1 ? `${point.eventCount} 个变化` : '状态变化';
  return `${point.frameIndex}F · ${eventText} · ${formatCompactNumber(
    point.beforeValue
  )} -> ${formatCompactNumber(point.afterValue)}`;
}

function formatTimelineNumber(value) {
  return Math.round(Number(value) || 0).toLocaleString('zh-CN');
}

function formatSigned(value) {
  const number = Number(value) || 0;
  return `${number > 0 ? '+' : ''}${number}`;
}

function clampPercent(value, min = 0, max = 100) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

function isSwitchEventAction(action) {
  return action?.type === 'switch';
}

function switchPreviewOffsetMs(action) {
  return !props.planningMode && isDraggingAction(action.id)
    ? (dragState.value?.currentOffsetMs ?? 0)
    : 0;
}

function collectSwitchRippleActionIds(switchAction) {
  const thresholdMs = Number(switchAction?.startMs);
  if (!switchAction || !Number.isFinite(thresholdMs)) {
    return switchAction?.id ? [switchAction.id] : [];
  }
  const ids = new Set([switchAction.id]);
  for (const item of props.actions) {
    if (!item || isSwitchTriggeredDerivedAction(item)) continue;
    if (item.sourceTriggeredFragment && !item.pairedJointAttack) continue;
    const editId = planningEditActionId(item);
    if (!editId) continue;
    const canonical = actionsById.value.get(editId) ?? item;
    if (isSwitchTriggeredDerivedAction(canonical)) continue;
    if (canonical.sourceTriggeredFragment && !canonical.pairedJointAttack) continue;
    if (Number(canonical.startMs) >= thresholdMs) {
      ids.add(editId);
    }
  }
  return [...ids];
}

function beginDrag(event, rawAction) {
  if(rawAction.sourceTriggeredFragment){event.preventDefault();handleActionSelect(event,rawAction);suppressClickActionId.value=rawAction.id;return;}
  if(dragState.value)return;
  const action = actionsById.value.get(rawAction.id) ?? rawAction;
  // A canceled drag can still dispatch a click on pointer release. Retain its
  // suppression until that click, or clear it when a new gesture starts.
  suppressClickActionId.value = '';
  if (
    (event.button ?? 0) !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  ) {
    return;
  }

  const rect = laneRef.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0) {
    emit('select-action', { actionId: action.id, mode: 'replace' });
    return;
  }

  event.preventDefault();
  // preventDefault keeps the drag stable, but also suppresses native focus.
  // Keep keyboard edits on the action just clicked without scrolling the lane.
  event.currentTarget?.focus?.({preventScroll:true});
  event.currentTarget?.setPointerCapture?.(event.pointerId);
  const isExplicitMultiSelection =
    selectedActionIdSet.value.has(action.id) &&
    selectedActionIdSet.value.size > 1;
  const isSwitchRippleDrag =
    !isExplicitMultiSelection && isSwitchEventAction(action);
  const actionIds = isExplicitMultiSelection
    ? props.actions
        .filter(item => selectedActionIdSet.value.has(item.id))
        .map(item => item.id)
    : isSwitchRippleDrag
      ? collectSwitchRippleActionIds(action)
      : [action.id];
  if (!selectedActionIdSet.value.has(action.id)) {
    emit('select-action', { actionId: action.id, mode: 'replace' });
  }
  const draggedActions = props.actions.filter(item =>
    actionIds.includes(item.id)
  );
  const minStartMs = Math.min(...draggedActions.map(item => item.startMs));
  const maxEndMs = Math.max(
    ...props.actions.filter(item=>actionIds.includes(planningEditActionId(item))).map(
      item =>
        item.startMs + (item.durationMs ?? DEFAULT_TIMELINE_ACTION_DURATION_MS)
    )
  );
  const rawMaxOffsetMs = Math.max(0, props.durationMs - maxEndMs);
  const maxOffsetMs =
    props.planningMode && props.snapMs > 0
      ? Math.floor(rawMaxOffsetMs / props.snapMs) * props.snapMs
      : rawMaxOffsetMs;
  const theme = event.currentTarget?.closest?.('[data-theme]')?.getAttribute?.('data-theme') ?? 'light';
  dragState.value = {
    pointerId:event.pointerId,
    actionId: action.id,
    actionIds,
    primaryInitialStartMs: Number(action.startMs) || 0,
    canChangeLane:
      !props.planningMode &&
      !isSwitchRippleDrag &&
      canChangeActionBatchLane(draggedActions, action),
    initialLaneId: resolveActionLaneId(action),
    targetLaneId: null,
    laneWidth: rect.width,
    initialClientX: event.clientX,
    initialClientY: event.clientY,
    initialPointerTimeMs:((event.clientX-rect.left)/rect.width)*props.durationMs,
    lastClientX:event.clientX,
    lastClientY:event.clientY,
    pointerDirection:0,
    moved: false,
    outOfBounds: false,
    altKey: Boolean(event.altKey),
    handoffSnap: null,
    theme,
    minOffsetMs: -minStartMs,
    maxOffsetMs,
    currentOffsetMs: 0,
    previewKey: '',
  };

  window.addEventListener('pointermove', handleDragMove);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('keydown', cancelDragOnEscape);
  window.addEventListener('keydown', handleDragModifierKey);
  window.addEventListener('keyup', handleDragModifierKey);
  window.addEventListener('blur', endDrag);
}

function beginEditableDrag(event, action) {
  if (isSwitchTriggeredDerivedAction(action)) return;
  beginDrag(event, actionsById.value.get(planningEditActionId(action))??action);
}

function planningEditActionId(action) {
  return action.pairedJointAttack ? action.sourceInputActionId : action.id;
}

function beginResize(event, action) {
  if (isSwitchTriggeredDerivedAction(action)||action.sourceTriggeredFragment) return;
  if ((event.button ?? 0) !== 0) {
    return;
  }

  const rect = laneRef.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0) {
    emit('select-action', action.id);
    return;
  }

  event.preventDefault();
  event.currentTarget?.setPointerCapture?.(event.pointerId);
  emit('select-action', action.id);
  resizeState.value = {
    actionId: action.id,
    laneWidth: rect.width,
    initialClientX: event.clientX,
    initialDurationMs: action.durationMs ?? DEFAULT_TIMELINE_ACTION_DURATION_MS,
    maxDurationMs: Math.max(
      MIN_ACTION_DURATION_MS,
      props.durationMs - action.startMs
    ),
  };

  window.addEventListener('pointermove', handleResizeMove);
  window.addEventListener('pointerup', endResize);
  window.addEventListener('pointercancel', endResize);
}

function nudgeAction(event, action, direction) {
  if(action.sourceTriggeredFragment){const origin=props.actions.find(item=>item.id===action.sourceInputActionId);if(origin)nudgeAction(event,origin,direction);return;}
  const stepMs = event.shiftKey ? props.snapMs * 4 : props.snapMs;
  const actionIds = selectedActionIdSet.value.has(action.id)
    ? props.selectedActionIds
    : [action.id];
  if (!selectedActionIdSet.value.has(action.id)) {
    emit('select-action', { actionId: action.id, mode: 'replace' });
  }
  emit('shift-selected-actions', {
    actionIds,
    offsetMs: direction * stepMs,
  });
}

function nudgeEditableAction(event, action, direction) {
  if (isSwitchTriggeredDerivedAction(action)) return;
  nudgeAction(event, action, direction);
}

function handleResizeMove(event) {
  if (!resizeState.value) {
    return;
  }

  const deltaMs =
    ((event.clientX - resizeState.value.initialClientX) /
      resizeState.value.laneWidth) *
    props.durationMs;
  const nextDurationMs = snapTimeMs(
    resizeState.value.initialDurationMs + deltaMs
  );
  emit('update-action-duration', {
    actionId: resizeState.value.actionId,
    durationMs: clampNumber(
      nextDurationMs,
      MIN_ACTION_DURATION_MS,
      resizeState.value.maxDurationMs
    ),
  });
}

function resolveVisibleTimelineDragBounds() {
  const vp = timelineViewportRef.value?.getBoundingClientRect?.();
  const shell = timelineShellRef.value?.getBoundingClientRect?.();
  const scale = scaleViewportRef.value?.getBoundingClientRect?.();
  if (!vp || vp.width <= 0 || vp.height <= 0) return null;
  const left = vp.left;
  const right = vp.right;
  const top = scale && scale.height > 0 ? Math.min(scale.top, vp.top) : vp.top;
  const bottom = shell && shell.height > 0 ? Math.min(shell.bottom, vp.bottom) : vp.bottom;
  return { left, right, top, bottom };
}

function isPointerOutsideVisibleTimeline(clientX, clientY) {
  if (!props.planningMode) return false;
  const bounds = resolveVisibleTimelineDragBounds();
  if (!bounds) return false;
  const x = Number(clientX);
  const y = Number(clientY);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom;
}

const ACTION_DRAG_ACTIVATION_PX = 4;

function handleDragMove(event) {
  if (!dragState.value) {
    return;
  }
  if(event.pointerId!=null&&dragState.value.pointerId!=null&&event.pointerId!==dragState.value.pointerId)return;

  const altKey = Boolean(event.altKey);
  const pointerDistance = Math.hypot(
    (Number(event.clientX) || 0) - (Number(dragState.value.initialClientX) || 0),
    (Number(event.clientY) || 0) - (Number(dragState.value.initialClientY) || 0)
  );
  const moved = Boolean(dragState.value.moved || pointerDistance >= ACTION_DRAG_ACTIVATION_PX);
  if (!moved) {
    dragState.value = {
      ...dragState.value,
      lastClientX: event.clientX,
      lastClientY: event.clientY,
      altKey,
    };
    return;
  }

  let targetLaneId = dragState.value.targetLaneId;
  if (dragState.value.canChangeLane) {
    const draggedActions = resolveDraggedActions(dragState.value);
    targetLaneId = resolveLegalBatchLaneAtPoint(
      event.clientY,
      draggedActions,
      actionsById.value.get(dragState.value.actionId)
    );
  }

  const rect=laneRef.value?.getBoundingClientRect();
  if(!rect?.width)return;
  // Compare coordinates within the content, so scrolling or resizing the
  // viewport during a captured pointer gesture cannot change the drop time.
  const outOfBounds = isPointerOutsideVisibleTimeline(event.clientX, event.clientY);
  const deltaMs=((event.clientX-rect.left)/rect.width)*props.durationMs-dragState.value.initialPointerTimeMs;
  const primaryStartMs = dragState.value.primaryInitialStartMs ?? (actionsById.value.get(dragState.value.actionId)?.startMs ?? 0);
  const rawPrimaryStartMs = primaryStartMs + deltaMs;
  let handoffSnap = null;
  let handoffGuide = null;
  let currentOffsetMs = outOfBounds
    ? 0
    : clampNumber(
        props.planningMode ? snapTimeMs(rawPrimaryStartMs) - primaryStartMs : snapTimeMs(deltaMs),
        dragState.value.minOffsetMs,
        dragState.value.maxOffsetMs
      );
  if (!outOfBounds && props.planningMode && props.durationMs > 0) {
    const { guide, ruler } = computeDragHandoffRuler({ ...dragState.value, outOfBounds: false }, rect.width, rawPrimaryStartMs);
    handoffGuide = guide ?? null;
    if (ruler?.points?.length) {
      const startPx = (rawPrimaryStartMs / props.durationMs) * rect.width;
      const snapped = snapCnHandoffRuler(ruler, startPx, { windowPx: 6, disabled: altKey });
      if (snapped) {
        const candidateOffset = snapped.inputAtMs - primaryStartMs;
        const clampedCandidate = clampNumber(candidateOffset, dragState.value.minOffsetMs, dragState.value.maxOffsetMs);
        if (clampedCandidate === candidateOffset) {
          currentOffsetMs = clampedCandidate;
          handoffSnap = {
            kind: snapped.kind,
            label: formatCnHandoffPointLabel(snapped),
            inputAtMs: snapped.inputAtMs,
            warning: snapped.kind === 'earliest' ? '可能丢后端伤' : '',
          };
        }
      }
    }
  }
  const targetMoveLaneId =
    targetLaneId && targetLaneId !== dragState.value.initialLaneId
      ? targetLaneId
      : null;
  const previewKey = outOfBounds
    ? 'out-of-bounds'
    : String(currentOffsetMs) + ':' + String(targetMoveLaneId ?? '');
  const shouldEmitPreview = previewKey !== dragState.value.previewKey;
  dragState.value = {
    ...dragState.value,
    laneWidth: rect.width,
    pointerDirection:event.clientX===dragState.value.lastClientX?dragState.value.pointerDirection:Math.sign(event.clientX-dragState.value.lastClientX),
    lastClientX:event.clientX,
    lastClientY:event.clientY,
    moved,
    outOfBounds,
    altKey,
    handoffGuide,
    handoffSnap,
    targetLaneId,
    currentOffsetMs,
    rawPrimaryStartMs,
    previewKey,
  };
  if(props.planningMode&&!outOfBounds&&edgeScrollFrame==null)edgeScrollFrame=requestAnimationFrame(scrollDraggedActionsAtEdge);
  if (shouldEmitPreview) {
    if (outOfBounds) {
      if(dragPreviewFrame!=null)cancelAnimationFrame(dragPreviewFrame);
      dragPreviewFrame=null;
      pendingDragPreview=null;
      emit('clear-action-placement-preview');
    } else {
      const payload={
        kind: 'move',
        actionIds: dragState.value.actionIds,
        primaryActionId: dragState.value.actionId,
        offsetMs: currentOffsetMs,
        targetLaneId: targetMoveLaneId,
      };
      if(props.planningMode){
        pendingDragPreview=payload;
        if(dragPreviewFrame==null)dragPreviewFrame=requestAnimationFrame(flushDragPreview);
      }else emit('preview-action-placement',payload);
    }
  }
}

function flushDragPreview(){
  if(dragPreviewFrame!=null)cancelAnimationFrame(dragPreviewFrame);
  dragPreviewFrame=null;
  const payload=pendingDragPreview;pendingDragPreview=null;
  if(payload)emit('preview-action-placement',payload);
}

function scrollDraggedActionsAtEdge(){
  edgeScrollFrame=null;
  const state=dragState.value,viewport=timelineViewportRef.value;
  if(!state||state.outOfBounds||!viewport)return;
  const rect=viewport.getBoundingClientRect(),margin=28;
  const x=state.lastClientX;
  // Do not pan away from a short block grabbed at the left edge while the
  // user is moving right (or vice versa). Keep direction while held still.
  const delta=x<rect.left+margin&&state.pointerDirection<0?-Math.ceil(16*Math.min(1,(rect.left+margin-x)/margin)):
    x>rect.right-margin&&state.pointerDirection>0?Math.ceil(16*Math.min(1,(x-rect.right+margin)/margin)):0;
  if(!delta)return;
  const previous=viewport.scrollLeft;viewport.scrollLeft+=delta;
  if(viewport.scrollLeft!==previous)synchronizeTimelineScroll('timeline');
}

function cancelDragOnEscape(event) {
  if (event.key !== 'Escape' || !dragState.value) return;
  event.preventDefault();
  endDrag(event);
}

function handleDragModifierKey(event) {
  if (event.key !== 'Alt' || !dragState.value) return;
  handleDragMove({
    clientX: dragState.value.lastClientX,
    clientY: dragState.value.lastClientY,
    altKey: Boolean(event.altKey),
    pointerId: dragState.value.pointerId,
  });
}

function endDrag(event) {
  if(event?.pointerId!=null&&dragState.value?.pointerId!=null&&event.pointerId!==dragState.value.pointerId)return;
  if(edgeScrollFrame!=null)cancelAnimationFrame(edgeScrollFrame);edgeScrollFrame=null;
  const upDistance = event?.type === 'pointerup' && dragState.value
    ? Math.hypot(
        (Number(event.clientX) || 0) - (Number(dragState.value.initialClientX) || 0),
        (Number(event.clientY) || 0) - (Number(dragState.value.initialClientY) || 0)
      )
    : 0;
  const wasActivated = Boolean(dragState.value?.moved || upDistance >= ACTION_DRAG_ACTIVATION_PX);
  const releasedOutOfBounds = event?.type === 'pointerup' && wasActivated
    ? isPointerOutsideVisibleTimeline(event.clientX, event.clientY)
    : false;
  if(event?.type==='pointerup'&&wasActivated&&!releasedOutOfBounds)handleDragMove(event);
  if(event?.type==='pointerup'&&dragState.value?.moved&&!releasedOutOfBounds)flushDragPreview();
  else {if(dragPreviewFrame!=null)cancelAnimationFrame(dragPreviewFrame);dragPreviewFrame=null;pendingDragPreview=null;}
  const completedDrag = dragState.value;
  if (!completedDrag) {
    return;
  }
  let completedMove = false;
  if (event?.type === 'pointerup' && completedDrag.moved && !releasedOutOfBounds) {
    const draggedActions = resolveDraggedActions(completedDrag);
    const targetLaneId = completedDrag.canChangeLane
      ? resolveLegalBatchLaneAtPoint(
          event.clientY,
          draggedActions,
          actionsById.value.get(completedDrag.actionId)
        )
      : null;
    const laneChanged = Boolean(
      targetLaneId && targetLaneId !== completedDrag.initialLaneId
    );
    completedMove = Boolean(completedDrag.currentOffsetMs || laneChanged);
    if (completedMove) {
      emit('move-selected-actions', {
        actionIds: completedDrag.actionIds,
        primaryActionId: completedDrag.actionId,
        offsetMs: completedDrag.currentOffsetMs,
        targetLaneId: laneChanged ? targetLaneId : null,
        ...(completedDrag.handoffSnap ? { exactTime: true } : {}),
      });
    }
  }
  if (completedMove || releasedOutOfBounds || event?.type === 'keydown' && event.key === 'Escape') {
    suppressClickActionId.value = completedDrag.actionId;
    if(completedMove || releasedOutOfBounds)window.setTimeout(() => {
      if (suppressClickActionId.value === completedDrag.actionId) {
        suppressClickActionId.value = '';
      }
    }, 0);
  }

  dragState.value = null;
  if(edgeScrollFrame!=null)cancelAnimationFrame(edgeScrollFrame);edgeScrollFrame=null;
  if (completedDrag.moved) {
    emit('clear-action-placement-preview');
  }
  window.removeEventListener('pointermove', handleDragMove);
  window.removeEventListener('pointerup', endDrag);
  window.removeEventListener('pointercancel', endDrag);
  window.removeEventListener('keydown', cancelDragOnEscape);
  window.removeEventListener('keydown', handleDragModifierKey);
  window.removeEventListener('keyup', handleDragModifierKey);
  window.removeEventListener('blur', endDrag);
}

function isDraggingAction(actionId) {
  return Boolean(dragState.value?.moved) && (dragState.value?.actionIds?.includes(actionId) ?? false);
}

function handleActionClick(event, action) {
  if (
    suppressClickActionId.value &&
    (suppressClickActionId.value === action.id || suppressClickActionId.value === planningEditActionId(action))
  ) {
    suppressClickActionId.value = '';
    return;
  }
  handleActionSelect(event, action);
}

function handleActionSelect(event, action) {
  // Modifier selection skips beginDrag's focus path. A committed selection
  // must also transfer keyboard edits away from the last form input.
  event.currentTarget?.focus?.({preventScroll:true});
  if (action.sourceTriggeredFragment && action.capturedReviewId) {
    selectReviewPoint([action.capturedReviewId], action.originalStartMs);
    if (props.compactPlanning) {
      emit('select-focus-item', { kind: 'action', id: action.id, data: action, fromTimelineClick: true });
    }
    return;
  }
  if (!props.compactPlanning) {
    emitTimelineFrame({
      timeMs: action.startMs,
      source: 'timeline-action',
    });
  }
  emit('select-action', {
    actionId: action.sourceInputActionId??action.id,
    mode: event.shiftKey
      ? 'range'
      : event.ctrlKey || event.metaKey
        ? 'toggle'
        : 'replace',
  });
  if (props.compactPlanning) {
    emit('select-focus-item', { kind: 'action', id: action.id, data: action, fromTimelineClick: true });
  }
}

function selectTimelineFrameFromPointer(event) {
  if (
    props.boxSelectionMode ||
    event.target?.closest?.(
      '.action-block, .switch-event-marker, .action-relation-hit, .cycle-boundary, .cooldown-window, .effect-interval, .timeline-state-curve-node, .timeline-frame-cursor'
    )
  ) {
    return;
  }
  if (props.compactPlanning) {
    const row = event.target?.closest?.('.lane-row');
    if (row?.dataset.actorId && ['actor-action','actor-kibo'].includes(row.dataset.laneKind)) {
      selectTimelineLaneIdentity(timelineLanes.value.find(lane => lane.id === row.dataset.laneId));
    }
    return;
  }
  emitTimelineFrameFromClientX(event.clientX, 'timeline-grid');
}

function beginTimelineCursorDrag(event) {
  if ((event.button ?? 0) !== 0) {
    return;
  }
  event.preventDefault();
  try {
    event.currentTarget?.setPointerCapture?.(event.pointerId);
  } catch {
    // Synthetic and assistive pointers may not have an active capture target.
  }
  timelineCursorDragState.value = { pointerId: event.pointerId };
  emitTimelineFrameFromClientX(event.clientX, 'timeline-cursor');
  window.addEventListener('pointermove', handleTimelineCursorDragMove);
  window.addEventListener('pointerup', endTimelineCursorDrag);
  window.addEventListener('pointercancel', endTimelineCursorDrag);
}

function handleTimelineCursorDragMove(event) {
  if (!timelineCursorDragState.value) {
    return;
  }
  emitTimelineFrameFromClientX(event.clientX, 'timeline-cursor');
}

function endTimelineCursorDrag(event) {
  if (timelineCursorDragState.value && event?.type === 'pointerup') {
    emitTimelineFrameFromClientX(event.clientX, 'timeline-cursor');
  }
  timelineCursorDragState.value = null;
  window.removeEventListener('pointermove', handleTimelineCursorDragMove);
  window.removeEventListener('pointerup', endTimelineCursorDrag);
  window.removeEventListener('pointercancel', endTimelineCursorDrag);
}

function nudgeTimelineCursor(event, direction) {
  emitTimelineFrame({
    frameIndex:
      timelineCursor.value.frameIndex + direction * (event.shiftKey ? 4 : 1),
    source: 'timeline-cursor',
  });
}

function emitTimelineFrameFromClientX(clientX, source) {
  const rect = laneRef.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || !Number.isFinite(clientX)) {
    return;
  }
  const ratio = clampNumber((clientX - rect.left) / rect.width, 0, 1);
  emitTimelineFrame({
    frameIndex: Math.round(ratio * timelineCursor.value.maxFrameIndex),
    source,
  });
}

function emitTimelineFrame({
  frameIndex = null,
  timeMs = null,
  statePointId = '',
  source = 'timeline-grid',
} = {}) {
  const hasFrameIndex =
    frameIndex !== null && frameIndex !== undefined && frameIndex !== '';
  const normalizedFrameIndex = clampNumber(
    Math.round(hasFrameIndex ? Number(frameIndex) : msToFrame(timeMs)),
    0,
    timelineCursor.value.maxFrameIndex
  );
  emit('select-timeline-frame', {
    frameIndex: normalizedFrameIndex,
    timeMs: frameToMs(normalizedFrameIndex),
    statePointId,
    source,
  });
}

function isActionActiveAtTimelineCursor(action) {
  const startMs = numberOrZero(action?.startMs);
  if (action?.type === 'switch') {
    return timelineCursor.value.frameIndex === msToFrame(startMs);
  }
  const durationMs = Math.max(
    WORKBENCH_FRAME_MS,
    numberOrZero(action?.durationMs)
  );
  return (
    timelineCursor.value.timeMs >= startMs &&
    timelineCursor.value.timeMs < startMs + durationMs
  );
}

function deleteActionSelection(action) {
  if(action.sourceTriggeredFragment){const origin=props.actions.find(item=>item.id===action.sourceInputActionId);if(origin)deleteActionSelection(origin);return;}
  const actionIds = selectedActionIdSet.value.has(action.id)
    ? props.selectedActionIds
    : [action.id];
  if (!selectedActionIdSet.value.has(action.id)) {
    emit('select-action', { actionId: action.id, mode: 'replace' });
  }
  emit('delete-selected-actions', { actionIds });
}

function deleteEditableActionSelection(action) {
  if (isSwitchTriggeredDerivedAction(action)) return;
  deleteActionSelection(action);
}

function openActionContextMenu(event, action) {
  if(action.sourceTriggeredFragment&&!action.pairedJointAttack)return;
  emit('open-action-context-menu', {
    actionId: planningEditActionId(action),
    x: event.clientX,
    y: event.clientY,
    targetStartMs: action.startMs,
  });
}

function openEditableActionContextMenu(event, action) {
  if (isSwitchTriggeredDerivedAction(action)) return;
  openActionContextMenu(event, action);
}

function openTimelineContextMenu(event) {
  const rect = laneRef.value?.getBoundingClientRect();
  const targetStartMs = rect?.width
    ? snapTimeMs(
        clampNumber(
          ((event.clientX - rect.left) / rect.width) * props.durationMs,
          0,
          props.durationMs
        )
      )
    : undefined;
  emit('open-action-context-menu', {
    actionId: '',
    x: event.clientX,
    y: event.clientY,
    targetStartMs,
  });
}

function openCycleBoundaryContextMenu(event, boundary) {
  emit('open-cycle-boundary-context-menu', {
    boundaryId: boundary.id,
    x: event.clientX,
    y: event.clientY,
  });
}

function beginCycleBoundaryDrag(event, boundary) {
  if ((event.button ?? 0) !== 0) {
    return;
  }
  const rect = laneRef.value?.getBoundingClientRect();
  emit('select-cycle-boundary', boundary.id);
  if (!rect || rect.width <= 0) {
    return;
  }
  event.preventDefault();
  event.currentTarget?.setPointerCapture?.(event.pointerId);
  cycleBoundaryDragState.value = {
    boundaryId: boundary.id,
    initialClientX: event.clientX,
    laneWidth: rect.width,
    initialTimeMs: boundary.timeMs,
    currentTimeMs: boundary.timeMs,
  };
  window.addEventListener('pointermove', handleCycleBoundaryDragMove);
  window.addEventListener('pointerup', endCycleBoundaryDrag);
  window.addEventListener('pointercancel', endCycleBoundaryDrag);
}

function handleCycleBoundaryDragMove(event) {
  const state = cycleBoundaryDragState.value;
  if (!state) {
    return;
  }
  const deltaMs =
    ((event.clientX - state.initialClientX) / state.laneWidth) *
    props.durationMs;
  cycleBoundaryDragState.value = {
    ...state,
    currentTimeMs: clampNumber(
      snapTimeMs(state.initialTimeMs + deltaMs),
      WORKBENCH_FRAME_MS,
      props.durationMs - WORKBENCH_FRAME_MS
    ),
  };
}

function endCycleBoundaryDrag(event) {
  const state = cycleBoundaryDragState.value;
  if (
    state &&
    event?.type === 'pointerup' &&
    state.currentTimeMs !== state.initialTimeMs
  ) {
    emit('update-cycle-boundary', {
      boundaryId: state.boundaryId,
      timeMs: state.currentTimeMs,
    });
  }
  cycleBoundaryDragState.value = null;
  window.removeEventListener('pointermove', handleCycleBoundaryDragMove);
  window.removeEventListener('pointerup', endCycleBoundaryDrag);
  window.removeEventListener('pointercancel', endCycleBoundaryDrag);
}

function cycleBoundaryTimeMs(boundary) {
  return cycleBoundaryDragState.value?.boundaryId === boundary.id
    ? cycleBoundaryDragState.value.currentTimeMs
    : boundary.timeMs;
}

function cycleBoundaryStyle(boundary) {
  return {
    left: `${clampPercent(
      (cycleBoundaryTimeMs(boundary) / props.durationMs) * 100
    )}%`,
  };
}

function selectActionRelation(relationId) {
  emit('select-action-relation', { relationId });
}

function isRelationSelected(relation) {
  return relation.kind === 'sequence'
    ? relation.id === props.selectedActionRelationId
    : relation.id === props.selectedActionEffectRelationId;
}

function selectTimelineRelation(relation) {
  if (relation.kind === 'sequence') {
    selectActionRelation(relation.id);
    return;
  }
  emit('select-action-effect-relation', relation.id);
}

function openTimelineRelationContextMenu(event, relation) {
  if (relation.kind === 'sequence') {
    openActionRelationContextMenu(event, relation.id);
  }
}

function openActionRelationContextMenu(event, relationId) {
  emit('open-action-relation-context-menu', {
    relationId,
    x: event.clientX,
    y: event.clientY,
  });
}

function beginBoxSelection(event) {
  if (
    !props.boxSelectionMode ||
    (event.button ?? 0) !== 0 ||
    event.target?.closest?.(
      '.action-block, .switch-event-marker, .action-relation-hit, .cooldown-window, .effect-interval'
    )
  ) {
    return;
  }
  const rect = laneRef.value?.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return;
  }

  event.preventDefault();
  const startX = clampNumber(event.clientX - rect.left, 0, rect.width);
  const startY = clampNumber(event.clientY - rect.top, 0, rect.height);
  boxSelectionState.value = {
    startX,
    startY,
    left: startX,
    top: startY,
    width: 0,
    height: 0,
    append: Boolean(event.ctrlKey || event.metaKey),
  };
  window.addEventListener('pointermove', handleBoxSelectionMove);
  window.addEventListener('pointerup', endBoxSelection);
  window.addEventListener('pointercancel', cancelBoxSelection);
}

function handleBoxSelectionMove(event) {
  const state = boxSelectionState.value;
  const rect = laneRef.value?.getBoundingClientRect();
  if (!state || !rect) {
    return;
  }
  const currentX = clampNumber(event.clientX - rect.left, 0, rect.width);
  const currentY = clampNumber(event.clientY - rect.top, 0, rect.height);
  boxSelectionState.value = {
    ...state,
    left: Math.min(state.startX, currentX),
    top: Math.min(state.startY, currentY),
    width: Math.abs(currentX - state.startX),
    height: Math.abs(currentY - state.startY),
  };
}

function endBoxSelection() {
  const state = boxSelectionState.value;
  const lane = laneRef.value;
  const laneRect = lane?.getBoundingClientRect();
  if (state && laneRect && state.width >= 3 && state.height >= 3) {
    const selectionRect = {
      left: laneRect.left + state.left,
      top: laneRect.top + state.top,
      right: laneRect.left + state.left + state.width,
      bottom: laneRect.top + state.top + state.height,
    };
    const foundActionIds = new Set(
      [...lane.querySelectorAll('[data-testid="workbench-timeline-action"]')]
        .filter(element =>
          rectanglesIntersect(selectionRect, element.getBoundingClientRect())
        )
        .map(element => element.dataset.actionId)
        .filter(Boolean)
    );
    const actionIds = [...new Set(props.actions.filter(action=>foundActionIds.has(action.id))
      .map(action=>action.sourceInputActionId??action.id))];
    if (actionIds.length > 0) {
      emit('select-action-group', {
        actionIds,
        primaryActionId: actionIds[actionIds.length - 1],
        mode: state.append ? 'append' : 'replace',
      });
    }
  }
  clearBoxSelectionListeners();
  boxSelectionState.value = null;
}

function cancelBoxSelection() {
  clearBoxSelectionListeners();
  boxSelectionState.value = null;
}

function clearBoxSelectionListeners() {
  window.removeEventListener('pointermove', handleBoxSelectionMove);
  window.removeEventListener('pointerup', endBoxSelection);
  window.removeEventListener('pointercancel', cancelBoxSelection);
}

function rectanglesIntersect(left, right) {
  return (
    left.left < right.right &&
    left.right > right.left &&
    left.top < right.bottom &&
    left.bottom > right.top
  );
}

function formatSignedFrameGap(gapMs) {
  const frameCount = Math.round((Number(gapMs) || 0) / WORKBENCH_FRAME_MS);
  return `${frameCount > 0 ? '+' : ''}${frameCount}f`;
}

function endResize() {
  resizeState.value = null;
  window.removeEventListener('pointermove', handleResizeMove);
  window.removeEventListener('pointerup', endResize);
  window.removeEventListener('pointercancel', endResize);
}

async function setTimelineZoom(value,anchorClientX) {
  userCustomizedZoom.value = true;
  const next=clampNumber(Number(value),props.planningMode?0.5:MIN_ZOOM,props.planningMode?12:MAX_ZOOM);
  if(next===timelineZoom.value)return;
  const viewport=timelineViewportRef.value,track=laneRef.value,sequence=++zoomSequence;
  if(!props.planningMode||!viewport||!track){timelineZoom.value=next;return;}
  const rect=viewport.getBoundingClientRect();
  const offset=clampNumber((anchorClientX??(rect.left+viewport.clientWidth/2))-rect.left,0,viewport.clientWidth);
  const anchorTime=(viewport.scrollLeft+offset)/track.getBoundingClientRect().width*props.durationMs;
  timelineZoom.value=next;await nextTick();
  if(sequence!==zoomSequence||!viewport.isConnected)return;
  viewport.scrollLeft=Math.max(0,anchorTime/props.durationMs*track.getBoundingClientRect().width-offset);
  if(dragState.value){
    const geometry=track.getBoundingClientRect(),state=dragState.value;
    // ScrollLeft can round to whole CSS pixels, especially when zoomed far
    // out. Re-anchor the gesture so zoom itself never edits semantic times.
    dragState.value={...state,initialPointerTimeMs:(state.lastClientX-geometry.left)/geometry.width*props.durationMs-state.currentOffsetMs};
  }
  synchronizeTimelineScroll('timeline');
}

function handleTimelineWheel(event){
  if(!props.planningMode)return;
  if(event.ctrlKey||event.metaKey){
    event.preventDefault();const direction=event.deltaY<0?1:-1;
    const scaled=Math.round(timelineZoom.value*(direction>0?1.15:1/1.15)/ZOOM_STEP)*ZOOM_STEP;
    void setTimelineZoom(scaled===timelineZoom.value?scaled+direction*ZOOM_STEP:scaled,event.clientX);
  }else if(event.shiftKey||Math.abs(event.deltaX)>Math.abs(event.deltaY)){
    event.preventDefault();const viewport=timelineViewportRef.value;if(!viewport)return;
    const unit=event.deltaMode===1?16:event.deltaMode===2?viewport.clientWidth:1;
    const delta=event.shiftKey?(event.deltaY||event.deltaX):event.deltaX;
    viewport.scrollLeft+=delta*unit;synchronizeTimelineScroll('timeline');
  }
}

function handleTimelineDurationChange(event) {
  const select = event?.target;
  emit('update-duration', Number(select?.value));
  void nextTick().then(() => {
    if (select?.isConnected) {
      select.value = String(props.durationMs);
    }
  });
}

function synchronizeTimelineScroll(source, explicitScrollLeft = null) {
  if (syncingTimelineScroll) return;
  const scrollLeft = explicitScrollLeft != null
    ? explicitScrollLeft
    : (source === 'scale'
      ? scaleViewportRef.value?.scrollLeft
      : source === 'hscroll'
        ? unifiedHScrollRef.value?.scrollLeft
        : timelineViewportRef.value?.scrollLeft);
  if (!Number.isFinite(scrollLeft)) return;
  syncingTimelineScroll = true;
  if (source !== 'scale' && scaleViewportRef.value && scaleViewportRef.value.scrollLeft !== scrollLeft) {
    scaleViewportRef.value.scrollLeft = scrollLeft;
  }
  if (source !== 'timeline' && timelineViewportRef.value && timelineViewportRef.value.scrollLeft !== scrollLeft) {
    timelineViewportRef.value.scrollLeft = scrollLeft;
  }
  if (source !== 'hscroll' && unifiedHScrollRef.value && unifiedHScrollRef.value.scrollLeft !== scrollLeft) {
    unifiedHScrollRef.value.scrollLeft = scrollLeft;
  }
  if (source !== 'marks') marksTrackRef.value?.setScrollLeft?.(scrollLeft);
  if (source !== 'curves') syncCurvesRef.value?.setScrollLeft?.(scrollLeft);
  syncingTimelineScroll = false;
  if(dragState.value?.moved)handleDragMove({clientX:dragState.value.lastClientX,clientY:dragState.value.lastClientY,altKey:Boolean(dragState.value.altKey)});
  refreshLibraryDrop();
}

function refreshLibraryDrop() {
  if (cnLibraryDrag.value) emit('refresh-library-drop');
}

async function ensureTimelineCursorVisible() {
  await nextTick();
  // Selecting the grabbed block also moves the cursor. Its automatic reveal
  // must not scroll the content underneath the pointer and change the grab.
  if(dragState.value||props.externalTimelineEntryDrag?.active)return;
  const viewport = timelineViewportRef.value;
  const track = laneRef.value;
  if (!viewport || !track || viewport.clientWidth <= 0) {
    return;
  }
  const cursorX =
    (timelineCursor.value.xPercent / 100) * track.getBoundingClientRect().width;
  const margin = Math.min(48, viewport.clientWidth * 0.12);
  const visibleLeft = viewport.scrollLeft + margin;
  const visibleRight = viewport.scrollLeft + viewport.clientWidth - margin;
  if (cursorX < visibleLeft) {
    viewport.scrollLeft = Math.max(0, cursorX - margin);
  } else if (cursorX > visibleRight) {
    viewport.scrollLeft = Math.max(0, cursorX - viewport.clientWidth + margin);
  } else {
    return;
  }
  synchronizeTimelineScroll('timeline');
}

async function revealPlanningAction(action) {
  // An explicit jump also reveals a cursor that was panned away without changing its frame.
  await ensureTimelineCursorVisible();
  const row = laneRowRefs.get(resolveActionLaneId(action));
  const shell = timelineShellRef.value;
  if (!row || !shell) return;
  const block = Array.from(row.querySelectorAll('[data-action-id]')).find(el => el.dataset.actionId === action.id);
  const target = (block ?? row).getBoundingClientRect();
  const viewport = shell.getBoundingClientRect();
  if (target.top < viewport.top) shell.scrollTop += target.top - viewport.top;
  else if (target.bottom > viewport.bottom) shell.scrollTop += target.bottom - viewport.bottom;
}

const timelinePanelRef = ref(null);
let cnLocateFlashEl = null;
let cnLocateFlashTimer = null;

function clearCnLocateFlash() {
  if (cnLocateFlashTimer) {
    clearTimeout(cnLocateFlashTimer);
    cnLocateFlashTimer = null;
  }
  if (cnLocateFlashEl) {
    cnLocateFlashEl.classList.remove('is-cn-locate-flash');
    cnLocateFlashEl.removeAttribute('data-cn-locate-flash');
    cnLocateFlashEl = null;
  }
}

function isDomTargetVisibleInTimeline(el) {
  if (!el || !el.isConnected) return false;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
  if (rect && (rect.width > 0 || rect.height > 0)) {
    return rect.width > 0 && rect.height > 0;
  }
  // JSDOM has no layout engine (all rects are 0x0); rely on connected DOM + ancestor visibility check
  const panelRect = timelinePanelRef.value?.getBoundingClientRect?.();
  if (panelRect && (panelRect.width > 0 || panelRect.height > 0)) {
    return false;
  }
  return true;
}

function resolveVisibleLocateTarget(locator) {
  if (!locator || !locator.id) {
    return { canLocate: false, status: 'missing', reason: '无对应可定位对象' };
  }
  const root = timelinePanelRef.value;
  if (!root) {
    return { canLocate: false, status: 'missing', reason: '当前时间轴尚未挂载，无法定位，可复制上方编号核对' };
  }

  if (locator.kind === 'action') {
    const actionMatches = (props.actions ?? []).filter(a => a.id === locator.id);
    if (actionMatches.length === 0) {
      return { canLocate: false, status: 'missing', reason: '该动作不在当前工作台编辑轴中，可复制上方动作编号核对' };
    }
    if (actionMatches.length > 1) {
      return { canLocate: false, status: 'ambiguous', reason: '当前轴中存在多个同编号动作，无法唯一定位，可复制上方动作编号核对' };
    }
    const domMatches = Array.from(root.querySelectorAll('[data-testid="workbench-timeline-action"][data-action-id]'))
      .filter(el => el.dataset.actionId === locator.id && isDomTargetVisibleInTimeline(el));
    if (domMatches.length === 1) {
      return {
        canLocate: true,
        status: 'ok',
        kind: 'action',
        id: locator.id,
        action: actionMatches[0],
        element: domMatches[0],
        reason: '',
      };
    }
    if (domMatches.length > 1) {
      return { canLocate: false, status: 'ambiguous', reason: '时间轴中存在多个同名动作块，无法唯一定位，可复制上方动作编号核对' };
    }
    return { canLocate: false, status: 'hidden', reason: '该动作未在当前可见时间轴轨道中显示，可复制上方动作编号核对' };
  }

  if (locator.kind === 'buff') {
    const allBuffBars = props.cnTimelineOverlays?.buffBars ?? [];
    const allDebuffBars = props.cnTimelineOverlays?.enemyDebuffs ?? [];
    const exactBuffs = allBuffBars.filter(b => b && b.id === locator.id);
    const exactDebuffs = allDebuffBars.filter(b => b && b.id === locator.id);
    const matchedBuffs = exactBuffs.length > 0 || exactDebuffs.length > 0
      ? exactBuffs
      : allBuffBars.filter(
          b => b && (b.instanceId === locator.id || b.applicationId === locator.id),
        );
    const matchedDebuffs = exactBuffs.length > 0 || exactDebuffs.length > 0
      ? exactDebuffs
      : allDebuffBars.filter(
          b => b && (b.instanceId === locator.id || b.applicationId === locator.id),
        );
    const allMatched = [...matchedBuffs, ...matchedDebuffs];
    if (allMatched.length === 0) {
      return {
        canLocate: false,
        status: 'missing',
        reason: '该状态在当前时间轴中无对应 Buff 条，可复制上方实例编号核对',
      };
    }

    const matchedIds = new Set(allMatched.map(b => b.id).filter(Boolean));
    const domMatches = Array.from(
      root.querySelectorAll('[data-testid="cn-timeline-buff-bar"], [data-testid="cn-timeline-stance-bar"]'),
    ).filter(el => matchedIds.has(el.dataset.buffId) && isDomTargetVisibleInTimeline(el));

    if (domMatches.length === 1) {
      const domEl = domMatches[0];
      const bar = allMatched.find(b => b.id === domEl.dataset.buffId) ?? allMatched[0];
      return {
        canLocate: true,
        status: 'ok',
        kind: 'buff',
        id: bar.id,
        bar,
        element: domEl,
        reason: '',
      };
    }
    if (domMatches.length > 1) {
      return {
        canLocate: false,
        status: 'ambiguous',
        reason: '时间轴中存在多条匹配的可见效果条，无法唯一定位，可复制上方实例编号核对',
      };
    }

    // Give an exact, honest reason why the bar is not visible in the live DOM
    const hasHeroOrKiboMatch = matchedBuffs.length > 0;
    const hasEnemyMatch = matchedDebuffs.length > 0;
    if (hasHeroOrKiboMatch && !props.cnOverlayLayers?.buffs) {
      return {
        canLocate: false,
        status: 'hidden',
        reason: '「Buff」图层当前已关闭，开启后方可定位到该条，或复制上方实例编号核对',
      };
    }
    if (hasEnemyMatch && !hasHeroOrKiboMatch && !props.cnOverlayLayers?.marks) {
      return {
        canLocate: false,
        status: 'hidden',
        reason: '「印记」图层当前已关闭，开启后方可定位到该条，或复制上方实例编号核对',
      };
    }
    if (allMatched.every(b => b.isInternalControl === true) && !props.cnOverlayLayers?.internalBuffs) {
      return {
        canLocate: false,
        status: 'hidden',
        reason: '该效果属于内部控制状态，当前未开启内部 Buff 显示，可复制上方实例编号核对',
      };
    }
    return {
      canLocate: false,
      status: 'hidden',
      reason: '该效果条当前被折叠或不在可见时间轴轨道中，可复制上方实例编号核对',
    };
  }

  return { canLocate: false, status: 'missing', reason: '无对应可定位对象' };
}

async function revealLocatedTimelineTarget(locator) {
  const resolved = resolveVisibleLocateTarget(locator);
  if (!resolved.canLocate || !resolved.element) {
    return { ok: false, reason: resolved.reason };
  }
  const el = resolved.element;
  const viewport = timelineViewportRef.value;
  const track = laneRef.value;
  if (viewport && track && viewport.clientWidth > 0) {
    const trackRect = track.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    let targetLeft = null;
    let targetWidth = elRect.width || 0;
    if (trackRect.width > 0 && elRect.width > 0 && viewport.contains(el)) {
      targetLeft = elRect.left - trackRect.left;
    } else if (trackRect.width > 0 && Number.isFinite(resolved.bar?.startMs ?? resolved.action?.startMs)) {
      const startMs = resolved.bar?.startMs ?? resolved.action?.startMs ?? 0;
      const dur = Math.max(1, Number(props.durationMs) || 30000);
      targetLeft = (startMs / dur) * trackRect.width;
    }
    if (targetLeft != null) {
      const margin = Math.min(48, viewport.clientWidth * 0.12);
      const visibleLeft = viewport.scrollLeft + margin;
      const visibleRight = viewport.scrollLeft + viewport.clientWidth - margin;
      if (targetLeft < visibleLeft || targetLeft + targetWidth > visibleRight) {
        viewport.scrollLeft = Math.max(0, targetLeft - Math.round(viewport.clientWidth * 0.25));
        synchronizeTimelineScroll('timeline');
      }
    }
  }

  const shell = timelineShellRef.value;
  if (shell && shell.contains(el)) {
    const targetRect = el.getBoundingClientRect();
    const shellRect = shell.getBoundingClientRect();
    if (targetRect.height > 0 && shellRect.height > 0) {
      if (targetRect.top < shellRect.top + 8) {
        shell.scrollTop += targetRect.top - shellRect.top - 16;
      } else if (targetRect.bottom > shellRect.bottom - 8) {
        shell.scrollTop += targetRect.bottom - shellRect.bottom + 16;
      }
    }
  } else {
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  await nextTick();
  el.focus?.({ preventScroll: true });

  clearCnLocateFlash();
  el.classList.add('is-cn-locate-flash');
  el.setAttribute('data-cn-locate-flash', 'true');
  cnLocateFlashEl = el;
  cnLocateFlashTimer = setTimeout(() => {
    clearCnLocateFlash();
  }, 1600);

  return { ok: true, kind: resolved.kind, id: resolved.id, bar: resolved.bar ?? null, action: resolved.action ?? null };
}

defineExpose({ revealPlanningAction, resolveVisibleLocateTarget, revealLocatedTimelineTarget });

watch(
  () => props.boxSelectionMode,
  enabled => {
    if (!enabled) {
      cancelBoxSelection();
    }
  }
);

// Editing/restoring the underlying document invalidates the gesture's anchors.
// Result-only duration publications must not cancel an active pointer session.
watch(()=>props.planningMode?props.actions.map(a=>`${a.id}:${a.startMs}:${a.inputSkillId??a.skillId}`).join('|'):'',()=>{
  if(dragState.value)endDrag();
});
watch(()=>props.planningContextKey,()=>{if(dragState.value)endDrag();});

watch([() => props.cursorFrameIndex, timelineZoom], () => {
  if(!props.planningMode)void ensureTimelineCursorVisible();
});
watch(()=>props.cursorFrameIndex,()=>{if(props.planningMode)void ensureTimelineCursorVisible();});

function setLaneRowRef(element, laneId) {
  if (element) {
    laneRowRefs.set(laneId, element);
  } else {
    laneRowRefs.delete(laneId);
  }
}

function resolveDraggedActions(state = dragState.value) {
  const actionIdSet = new Set(state?.actionIds ?? []);
  return props.actions.filter(action => actionIdSet.has(action.id));
}

function canChangeActionBatchLane(actions, primaryAction) {
  return timelineLanes.value.some(lane => {
    const plan = createWorkbenchTimelineBatchLaneMovePlan({
      actions,
      actionIds: actions.map(action => action.id),
      primaryActionId: primaryAction?.id,
      targetLane: lane,
    });
    return plan?.changesOwner;
  });
}

function resolveLegalBatchLaneAtPoint(clientY, actions, primaryAction) {
  if (!Number.isFinite(clientY)) {
    return null;
  }

  for (const lane of timelineLanes.value) {
    if (!lane.editable) {
      continue;
    }
    const plan = createWorkbenchTimelineBatchLaneMovePlan({
      actions,
      actionIds: actions.map(action => action.id),
      primaryActionId: primaryAction?.id,
      targetLane: lane,
    });
    if (!plan) {
      continue;
    }
    const element = laneRowRefs.get(lane.id);
    const rect = element?.getBoundingClientRect?.();
    if (!rect || rect.height <= 0) {
      continue;
    }
    if (clientY >= rect.top && clientY <= rect.bottom) {
      return lane.id;
    }
  }

  return null;
}

function handleTimelineEntryDragOver(event, lane) {
  const entry = resolveTimelineEntryDrag(event);
  if (!acceptsTimelineEntry(entry, lane)) {
    if (externalDropTargetLaneId.value) endTimelineShelfEntryHover();
    return;
  }
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy';
  }
  externalDropTargetLaneId.value = lane.id;
  const startMs = resolveTimelineEntryDropStartMs(event, lane);
  const previewKey =
    lane.id +
    ':' +
    String(startMs) +
    ':' +
    String(entry.skillId ?? entry.eventType ?? entry.type);
  if (previewKey !== timelineEntryPlacementPreviewKey.value) {
    timelineEntryPlacementPreviewKey.value = previewKey;
    emit('preview-action-placement', {
      kind: 'insert',
      entry,
      laneId: lane.id,
      startMs,
    });
  }
}

function handleTimelineEntryDragLeave(event, lane) {
  if (
    externalDropTargetLaneId.value === lane.id &&
    !event.currentTarget?.contains?.(event.relatedTarget)
  ) {
    endTimelineShelfEntryHover();
  }
}

function handleTimelineEntryDrop(event, lane) {
  const entry = resolveTimelineEntryDrag(event);
  if (!acceptsTimelineEntry(entry, lane)) {
    if (externalDropTargetLaneId.value) endTimelineShelfEntryHover();
    return;
  }
  event.preventDefault();
  const startMs = resolveTimelineEntryDropStartMs(event, lane);
  emit('insert-timeline-entry', {
    entry,
    laneId: lane.id,
    laneKind: lane.kind,
    actorId: lane.actorId ?? null,
    startMs,
  });
  endTimelineShelfEntryHover();
}

function acceptsTimelineEntry(entry, lane) {
  return props.planningMode ? canDropCnPlanningEntry(entry, lane, props.timelineEntryDefaultActorId)
    : isWorkbenchTimelineEntryAllowedInLane(entry, lane);
}

function resolveTimelineEntryDropStartMs(event, lane) {
  const rect = laneRowRefs.get(lane.id)?.getBoundingClientRect?.();
  return rect?.width
    ? clampNumber(
        snapTimeMs(
          ((event.clientX - rect.left) / rect.width) * props.durationMs
        ),
        0,
        props.durationMs - WORKBENCH_FRAME_MS
      )
    : 0;
}

function resolveTimelineEntryDrag(event) {
  const dataTransfer = event?.dataTransfer;
  return (
    timelineShelfEntryDrag.value ??
    parseWorkbenchTimelineEntry(
      dataTransfer?.getData?.(WORKBENCH_TIMELINE_ENTRY_MIME) ||
        dataTransfer?.getData?.('text/plain')
    )
  );
}

function beginTimelineShelfEntryDrag(event, source) {
  const entry = createWorkbenchTimelineEntry(source);
  if (!entry) {
    event.preventDefault();
    return;
  }
  timelineShelfEntryDrag.value = entry;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData(
      WORKBENCH_TIMELINE_ENTRY_MIME,
      serializeWorkbenchTimelineEntry(entry)
    );
    event.dataTransfer.setData('text/plain', entry.label ?? entry.type);
  }
}

function endTimelineShelfEntryDrag() {
  timelineShelfEntryDrag.value = null;
  endTimelineShelfEntryHover();
}

function endTimelineShelfEntryHover() {
  externalDropTargetLaneId.value = '';
  timelineEntryPlacementPreviewKey.value = '';
  emit('clear-action-placement-preview');
}

function insertTimelineShelfEntry(entry) {
  const laneKind = resolveWorkbenchTimelineLaneKind(entry);
  const lane = timelineLanes.value.find(
    item =>
      item.editable &&
      item.kind === laneKind &&
      (laneKind === 'enemy-event' ||
        item.actorId === props.timelineEntryDefaultActorId)
  );
  if (!lane) {
    return;
  }
  emit('insert-timeline-entry', {
    entry,
    laneId: lane.id,
    laneKind: lane.kind,
    actorId: lane.actorId ?? null,
    startMs: 0,
  });
}

function formatZoom(value) {
  return `${Number(value)
    .toFixed(2)
    .replace(/\.?0+$/, '')}x`;
}

function snapTimeMs(value) {
  const snap = Math.max(
    WORKBENCH_FRAME_MS,
    Number(props.snapMs) || WORKBENCH_FRAME_MS
  );
  return snap === WORKBENCH_FRAME_MS
    ? snapMsToFrame(value)
    : Math.round(value / snap) * snap;
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

onBeforeUnmount(() => {
  clearCnLocateFlash();
  closeDurationPopover();
  closeCnHitCandidatePopover(false);
  stopCnHitPointerTracking();
  if (cnHitSuppressClickTimer) clearTimeout(cnHitSuppressClickTimer);
  stopSpecialResourceThemeObserver();
  cancelCnSlotReorder();
  endDrag();
  endResize();
  cancelBoxSelection();
  endCycleBoundaryDrag();
  endTimelineCursorDrag();
  emit('clear-action-placement-preview');
});
</script>

<style scoped>
.cn-switch-marker{position:absolute;top:0;bottom:0;border-left:1px dashed #fbbf24;z-index:2;pointer-events:none}.cn-switch-marker span{position:absolute;bottom:2px;left:4px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#172127;color:#fbbf24;font-size:11px;padding:2px 4px;border-radius:3px}
.panel {
  min-width: 0;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 4px;
  background: #1c2228;
}

.timeline-panel {
  --timeline-scrollbar-clearance-height: 20px;

  display: flex;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
}

.panel-title {
  position: relative;
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  min-height: 42px;
  padding: 6px 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.panel-icon {
  width: 17px;
  height: 17px;
  color: #79c7b9;
}

h2 {
  margin: 0;
  font-size: 14px;
}

.timeline-tools {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
}
.timeline-zoom-controls { display: flex; align-items: center; gap: 5px; }
.lane-identity-content { min-width: 0; }

.timeline-placement-mode {
  display: inline-grid;
  grid-template-columns: repeat(2, 42px);
  height: 28px;
  padding: 2px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 4px;
  background: rgba(5, 9, 12, 0.48);
}

.timeline-placement-mode button {
  min-width: 0;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: #91a0a9;
  font-size: 11px;
  line-height: 22px;
  cursor: pointer;
}

.timeline-placement-mode button:hover,
.timeline-placement-mode button:focus-visible {
  color: #d7e5e8;
}

.timeline-placement-mode button.active {
  background: #2d6d69;
  color: #f4ffff;
}

.timeline-view-options {
  position: relative;
  z-index: 32;
}

.timeline-view-options summary {
  display: inline-flex;
  min-height: 24px;
  align-items: center;
  gap: 4px;
  padding: 0 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 4px;
  background: #171d22;
  color: #cbd4d9;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  list-style: none;
}

.timeline-view-options summary::-webkit-details-marker {
  display: none;
}

.timeline-view-options[open] summary {
  border-color: #79c7b9;
  color: #edfffb;
}

.timeline-view-options-menu {
  position: absolute;
  top: calc(100% + 7px);
  right: 0;
  display: grid;
  width: min(560px, calc(100vw - 32px));
  gap: 9px;
  padding: 10px;
  border: 1px solid rgba(121, 199, 185, 0.34);
  border-radius: 4px;
  background: #10161b;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.5);
}

.timeline-cursor-readout {
  min-width: 92px;
  color: #dff6f1;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  text-align: center;
  white-space: nowrap;
}

.controlled-actor-readout {
  min-width: 118px;
  padding: 5px 8px;
  border: 1px solid rgba(121, 199, 185, 0.28);
  border-radius: 4px;
  background: #182521;
  color: #d9f5ef;
  font-size: 11px;
  font-weight: 700;
  text-align: center;
  white-space: nowrap;
}

.timeline-playback-controls,
.playback-range-mode {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.playback-rate-select {
  min-height: 26px;
  padding: 0 5px;
  border: 1px solid #3a454e;
  border-radius: 3px;
  color: #dfe5ea;
  background: #171d22;
  font-size: 11px;
}

.playback-range-mode {
  padding: 2px;
  border: 1px solid #344048;
  border-radius: 4px;
  background: #171d22;
}

.playback-range-mode button {
  min-height: 20px;
  padding: 0 6px;
  border: 0;
  border-radius: 2px;
  color: #8f9aa3;
  background: transparent;
  font-size: 11px;
  cursor: pointer;
}

.playback-range-mode button.active {
  color: #e8f8f4;
  background: #275047;
}

.timeline-entry-palette {
  position: relative;
  z-index: 30;
}

.timeline-entry-palette summary {
  display: inline-flex;
  min-height: 24px;
  align-items: center;
  gap: 4px;
  padding: 0 7px;
  border: 1px solid rgba(121, 199, 185, 0.34);
  border-radius: 4px;
  background: #18221f;
  color: #dff6f1;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  list-style: none;
}

.timeline-entry-palette summary::-webkit-details-marker {
  display: none;
}

.timeline-entry-palette[open] summary {
  border-color: #79c7b9;
  background: #20352f;
}

.timeline-entry-palette-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  display: grid;
  width: 190px;
  gap: 4px;
  padding: 6px;
  border: 1px solid rgba(121, 199, 185, 0.34);
  border-radius: 4px;
  background: #11171b;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.42);
}

.timeline-entry-palette-menu button {
  display: grid;
  min-height: 28px;
  grid-template-columns: 9px minmax(0, 1fr);
  align-items: center;
  gap: 7px;
  padding: 0 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  background: #182026;
  color: #e5edf2;
  font: inherit;
  font-size: 11px;
  text-align: left;
  cursor: grab;
}

.timeline-entry-palette-menu button:hover,
.timeline-entry-palette-menu button:focus-visible {
  border-color: rgba(121, 199, 185, 0.58);
  background: #21302d;
}

.timeline-entry-palette-menu i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: #79c7b9;
}

.timeline-entry-palette-menu i.type-resource {
  background: #9bc478;
}

.timeline-entry-palette-menu i.type-kiboEvent {
  background: #82b688;
}

.timeline-entry-palette-menu i.type-enemyEvent {
  background: #e1848e;
}

.timeline-entry-palette-menu i.type-switch {
  background: #a6b7ff;
}

.state-layer-toggle-group,
.state-track-toggle-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.state-layer-toggle,
.state-track-toggle {
  display: inline-flex;
  min-height: 22px;
  align-items: center;
  gap: 5px;
  padding: 0 6px;
  border: 1px solid rgba(223, 249, 243, 0.18);
  border-radius: 4px;
  background: #151b20;
  color: #b8c0c7;
  font-size: 11px;
  cursor: pointer;
}

.state-layer-toggle.has-points,
.state-track-toggle.has-points {
  color: #dff6f1;
}

.state-layer-toggle input,
.state-track-toggle input {
  width: 13px;
  height: 13px;
  margin: 0;
  accent-color: #dff9f3;
}

.state-layer-toggle span,
.state-track-toggle span {
  white-space: nowrap;
}

.icon-control {
  display: inline-grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 1px solid rgba(121, 199, 185, 0.32);
  border-radius: 4px;
  background: rgba(121, 199, 185, 0.1);
  color: #dff6f1;
  cursor: pointer;
}

.icon-control:hover {
  filter: brightness(1.16);
}

.icon-control.active {
  border-color: rgba(121, 199, 185, 0.86);
  background: rgba(121, 199, 185, 0.24);
  box-shadow: inset 0 0 0 1px rgba(121, 199, 185, 0.2);
}

.icon-control:disabled {
  opacity: 0.38;
  cursor: default;
  filter: none;
}

.control-icon {
  width: 14px;
  height: 14px;
}

.zoom-slider {
  width: 118px;
  accent-color: #79c7b9;
}

.zoom-value {
  min-width: 28px;
  color: #b8c0c7;
  font-size: 12px;
  text-align: right;
}

.timeline-duration-control {
  display: inline-flex;
  min-height: 24px;
  align-items: center;
  gap: 4px;
  color: #8f9aa3;
  font-size: 10px;
  white-space: nowrap;
}

.timeline-duration-control select {
  height: 24px;
  padding: 0 18px 0 6px;
  border: 1px solid rgba(121, 199, 185, 0.3);
  border-radius: 3px;
  background: #151d22;
  color: #d7e2e5;
  font: inherit;
  font-size: 11px;
}

.timeline-scale {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: 188px minmax(0, 1fr);
  gap: 0;
  padding: 7px 10px 0;
  overflow-y: scroll;
  scrollbar-color: transparent transparent;
  scrollbar-gutter: stable;
  --timeline-tick-height: 18px;
  --timestop-row-height: 16px;
  --timeline-ruler-height: calc(var(--timeline-tick-height) + var(--timestop-ruler-rows) * var(--timestop-row-height));
  color: #8f9aa3;
  font-size: 12px;
}

.timeline-scale::-webkit-scrollbar-thumb,
.timeline-scale::-webkit-scrollbar-track {
  background: transparent;
}

.scale-spacer {
  display: flex;
  flex-direction: column;
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
}
.scale-operation-label, .scale-time-label {
  display: grid;
  align-items: center;
  justify-items: end;
  padding-inline-end: 12px;
}
.scale-operation-label {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  min-width: 24px;
  min-height: 26px;
  width: 100%;
  padding: 0 10px 0 6px;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
  color: var(--muted);
  font: inherit;
  cursor: pointer;
  outline: none;
}
.scale-operation-label:hover {
  background: var(--focus-soft);
  color: var(--ink);
}
.scale-operation-label:focus-visible {
  box-shadow:
    inset 0 2px 0 0 var(--focus),
    inset 0 -2px 0 0 var(--focus);
}
.scale-operation-legend {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
}
.scale-legend-mouse {
  display: block;
}
.scale-time-label { height: var(--timeline-ruler-height); }


.scale-viewport,
.timeline-viewport {
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
}

.timeline-viewport {
  overflow-x: scroll;
}

.scale-viewport {
  scrollbar-width: none;
}

.scale-viewport::-webkit-scrollbar {
  display: none;
}

.scale-track {
  position: relative;
  height: var(--timeline-ruler-height);
  min-width: 100%;
}

.timeline-scale-cursor {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: #79c7b9;
  box-shadow: 0 0 5px rgba(121, 199, 185, 0.72);
  pointer-events: none;
  transform: translateX(-0.5px);
}

.scale-track > span {
  position: absolute;
  top: 0;
  white-space: nowrap;
  transform: translateX(-50%);
}

.scale-track > span:first-child {
  transform: none;
}

.scale-track > span:last-of-type {
  transform: translateX(-100%);
}

.cn-timestop-curtain {
  position: absolute;
  inset-block: 0;
  z-index: 1;
  box-sizing: border-box;
  border-inline: 1px dashed var(--timestop-line, #5c58506b);
  background: var(--timestop-wash, rgba(42, 40, 37, 0.08));
  pointer-events: none;
  box-shadow: inset 5px 0 8px -6px var(--timestop-line, #5c58506b),
    inset -5px 0 8px -6px var(--timestop-line, #5c58506b);
}

.cn-timestop-curtain.is-live-estimated {
  border-inline-style: dashed;
  border-inline-color: color-mix(in srgb, var(--focus) 58%, var(--timestop-line, #5c58506b));
  opacity: 0.78;
}

.cn-timestop-curtain.is-live-uncertain {
  border-inline-style: dotted;
  opacity: 0.66;
}

.cn-timestop-ruler.is-live-estimated,
.cn-timestop-ruler.is-live-uncertain {
  border-style: dashed;
  opacity: 0.86;
}

:global([data-theme='dark'] .cn-timestop-curtain.is-live-estimated) {
  border-inline-color: color-mix(in srgb, #7dd3fc 52%, var(--timestop-line, #c5bdb278));
  opacity: 0.84;
}

.cn-timestop-ruler {
  position: absolute;
  top: calc(var(--timeline-tick-height) + var(--timestop-row) * var(--timestop-row-height));
  z-index: 2;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  height: 14px;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: var(--surface);
  color: var(--body);
  font: 600 10px/1 var(--f-mono, monospace);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
}
.cn-timestop-ruler.is-text-omitted {
  top: calc(var(--timeline-tick-height) + var(--timestop-row) * var(--timestop-row-height) + 4px);
  z-index: 1;
  height: 6px;
  border-color: var(--timestop-line, var(--line-strong));
  background: var(--timestop-wash, rgba(42, 40, 37, 0.14));
}
.cn-timestop-ruler:hover, .cn-timestop-ruler:focus-visible {
  color: var(--mark);
  outline: 1px solid var(--mark);
  outline-offset: -1px;
}
.cn-timestop-ruler.is-text-omitted:hover, .cn-timestop-ruler.is-text-omitted:focus-visible {
  z-index: 3;
  border-color: var(--mark);
  background: color-mix(in srgb, var(--mark) 24%, var(--surface));
}
:global([data-theme='dark'] .timeline-panel) {
  --timestop-wash: rgba(0, 0, 0, 0.42);
  --timestop-line: #c5bdb278;
  --handoff-safe: #2dd4bf;
  --handoff-effect-safe: #60a5fa;
  --handoff-cooldown: #38bdf8;
  --handoff-switch: #c084fc;
  --handoff-earliest: #fb923c;
  --handoff-sustained: #facc15;
  --handoff-on-badge: #121519;
}

.timeline-shell {
  display: grid;
  min-height: 0;
  flex: 1 1 auto;
  grid-template-columns: 188px minmax(0, 1fr);
  gap: 0;
  margin: 7px 10px 10px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.lane-labels,
.timeline-lane {
  display: grid;
  align-content: start;
  gap: 3px;
  min-width: 100%;
}

.timeline-lane {
  position: relative;
}

.timeline-scrollbar-clearance {
  height: var(--timeline-scrollbar-clearance-height);
  min-height: var(--timeline-scrollbar-clearance-height);
  box-sizing: border-box;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  background: #11171c;
  pointer-events: none;
}

.timeline-scrollbar-clearance.label-clearance {
  border-right: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 0 0 0 4px;
}

.timeline-scrollbar-clearance.track-clearance {
  min-width: 100%;
  margin-top: 3px;
  border-radius: 0 0 4px;
}

.timeline-export-mode .timeline-viewport {
  scrollbar-width: none;
}

.timeline-export-mode .timeline-viewport::-webkit-scrollbar {
  display: none;
}

.timeline-lane.box-selection-active {
  cursor: crosshair;
  user-select: none;
}

.action-relation-layer {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.cycle-section-highlight {
  position: absolute;
  inset-block: 0;
  z-index: 0;
  border-inline: 1px solid rgba(121, 199, 185, 0.24);
  background: rgba(121, 199, 185, 0.07);
  pointer-events: none;
}

.cycle-boundary {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 6;
  width: 1px;
  padding: 0;
  border: 0;
  border-left: 1px dashed rgba(242, 179, 102, 0.78);
  background: transparent;
  color: #f2c781;
  cursor: ew-resize;
}

.cycle-boundary::after {
  position: absolute;
  inset: 0 -7px;
  content: '';
}

.cycle-boundary span {
  position: absolute;
  top: 4px;
  left: 5px;
  padding: 2px 5px;
  border: 1px solid rgba(242, 179, 102, 0.44);
  border-radius: 3px;
  background: #2a241b;
  color: #f5d39d;
  font-size: 9px;
  font-weight: 800;
  white-space: nowrap;
}

.cycle-boundary.selected {
  border-left-style: solid;
  border-left-color: #79c7b9;
  filter: drop-shadow(0 0 3px rgba(121, 199, 185, 0.5));
}

.cycle-boundary.selected span {
  border-color: #79c7b9;
  background: #21423d;
  color: #e8fffa;
}

.action-relation-path {
  fill: none;
  stroke: rgba(121, 199, 185, 0.64);
  stroke-width: 1.5;
}

.action-relation-endpoint {
  fill: #79c7b9;
  stroke: #14191e;
  stroke-width: 1;
}

.action-relation-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 10;
  pointer-events: stroke;
  cursor: pointer;
}

.action-relation[class*='kind-effect-'] {
  color: #7eb0ff;
}

.action-relation.kind-effect-consume {
  color: #ff8792;
}

.action-relation[class*='kind-effect-'] .action-relation-path {
  stroke: currentColor;
}

.action-relation[class*='kind-effect-'] .action-relation-endpoint {
  fill: currentColor;
}

.action-relation.kind-effect-refresh .action-relation-path,
.action-relation.kind-effect-consume .action-relation-path {
  stroke-dasharray: 4 2;
}

.action-relation.status-unsatisfied .action-relation-path,
.action-relation.status-blocked .action-relation-path,
.action-relation.status-invalid .action-relation-path {
  opacity: 0.55;
  stroke-dasharray: 2 3;
}

.action-relation.selected .action-relation-path {
  stroke: #f2b366;
  stroke-width: 2.5;
  filter: drop-shadow(0 0 3px rgba(242, 179, 102, 0.55));
}

.action-relation.selected .action-relation-endpoint {
  fill: #f2b366;
}

.box-selection-overlay {
  position: absolute;
  z-index: 5;
  border: 1px solid rgba(121, 199, 185, 0.9);
  background: rgba(121, 199, 185, 0.13);
  box-shadow: inset 0 0 0 1px rgba(121, 199, 185, 0.12);
  pointer-events: none;
}

.action-placement-guide {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 6;
  width: 0;
  border-left: 1px dashed currentColor;
  color: #70d6b7;
  pointer-events: none;
}

.action-placement-guide.suggested {
  border-left-style: solid;
  border-left-width: 2px;
}

.action-placement-guide.status-adjustable {
  color: #f2c56b;
}

.action-placement-guide.status-blocked {
  color: #ef767a;
}

.action-placement-guide.status-unresolved {
  color: #9aa7b0;
}

.action-placement-guide span {
  position: absolute;
  top: 2px;
  left: 3px;
  padding: 1px 3px;
  border-radius: 2px;
  background: rgba(11, 15, 18, 0.9);
  color: currentColor;
  font-size: 9px;
  line-height: 13px;
  white-space: nowrap;
}

.timeline-frame-cursor {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 7;
  width: 1px;
  background: #79c7b9;
  box-shadow: 0 0 7px rgba(121, 199, 185, 0.48);
  pointer-events: none;
  transform: translateX(-0.5px);
}

.timeline-frame-cursor-handle {
  position: absolute;
  top: 0;
  left: 50%;
  width: 12px;
  height: 14px;
  border: 1px solid rgba(121, 199, 185, 0.8);
  border-radius: 3px;
  background: #21423d;
  cursor: ew-resize;
  outline: none;
  pointer-events: auto;
  transform: translateX(-50%);
}

.timeline-frame-cursor-handle:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.88);
  outline-offset: 2px;
}

.lane-label {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 64px;
  padding: 5px 10px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-right-color: rgba(255, 255, 255, 0.14);
  border-radius: 4px 0 0 4px;
  background: #151b20;
}

.lane-label > span:not(.lane-avatar) {
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lane-label small {
  color: #8f9aa3;
  font-size: 11px;
}

.lane-label.identity {
  border-left: 3px solid var(--lane-accent);
}

.lane-label.identity[role='button'] {
  cursor: pointer;
}

.lane-label.identity:hover,
.lane-label.identity:focus-visible,
.lane-label.identity.active {
  border-color: color-mix(in srgb, var(--lane-accent) 72%, white 28%);
  background: color-mix(in srgb, var(--lane-accent) 12%, #151b20 88%);
  outline: none;
}

.lane-label.identity.controlled-actor {
  border-color: color-mix(in srgb, var(--lane-accent) 82%, white 18%);
  box-shadow: inset 3px 0 0 var(--lane-accent);
  background: color-mix(in srgb, var(--lane-accent) 16%, #151b20 84%);
}

.lane-avatar {
  position: relative;
  display: grid;
  width: 46px;
  height: 46px;
  flex: 0 0 46px;
  place-items: center;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--lane-accent) 64%, #ffffff 36%);
  border-radius: 4px;
  background: color-mix(in srgb, var(--lane-accent) 22%, #10151a 78%);
  color: #f4fbff;
  font-size: 16px;
  font-weight: 800;
}

.lane-avatar-command {
  padding: 0;
  font: inherit;
  cursor: pointer;
}

.lane-label[data-lane-kind='actor-action'] {
  align-items: flex-start;
  min-height: 164px;
  padding: 8px 7px 120px;
}

.lane-label[data-lane-kind='actor-action'] .lane-avatar {
  width: 44px;
  height: 44px;
  flex-basis: 44px;
}

.lane-avatar img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.lane-avatar img.missing {
  display: none;
}

.enemy-avatar {
  border-radius: 50%;
  color: #ffe5e8;
}

.lane-identity-copy,
.lane-subtrack-copy {
  display: grid;
  min-width: 0;
  gap: 2px;
}

.lane-identity-command,
.lane-direct-identity {
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.lane-identity-command {
  padding: 2px 0;
}

.lane-direct-identity {
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  gap: 9px;
  padding: 0;
}

.lane-avatar-command:hover,
.lane-avatar-command:focus-visible,
.lane-identity-command:hover,
.lane-identity-command:focus-visible,
.lane-direct-identity:hover,
.lane-direct-identity:focus-visible,
.lane-loadout-slot:hover,
.lane-loadout-slot:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--lane-accent) 74%, white 26%);
  outline-offset: 1px;
}

.lane-loadout-rack {
  position: absolute;
  right: 5px;
  bottom: 3px;
  left: 5px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 4px;
  height: 110px;
}

.lane-loadout-slot {
  position: relative;
  display: grid;
  min-width: 0;
  padding: 0;
  place-items: center;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 2px;
  background: #0e1418;
  color: #7f8b91;
  font-size: 10px;
  font-weight: 800;
  cursor: pointer;
}

.lane-loadout-slot.equipped {
  border-color: color-mix(in srgb, var(--lane-accent) 64%, white 36%);
  color: #e8f5f3;
}

.lane-loadout-slot img,
.lane-kibo-icon img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.lane-loadout-slot img.missing,
.lane-kibo-icon img.missing {
  display: none;
}

.lane-identity-copy strong,
.lane-subtrack-copy strong {
  overflow: hidden;
  color: #f3f7f8;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lane-identity-copy small,
.lane-subtrack-copy small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lane-slot-index {
  position: absolute;
  top: 5px;
  right: 7px;
  color: color-mix(in srgb, var(--lane-accent) 62%, #7f8991 38%);
  font-size: 9px;
  font-style: normal;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.lane-kibo-mark,
.lane-curve-mark {
  width: 9px;
  height: 9px;
  flex: 0 0 9px;
  border: 1px solid color-mix(in srgb, var(--lane-accent) 72%, white 28%);
  border-radius: 50%;
  background: color-mix(in srgb, var(--lane-accent) 64%, #142019 36%);
  box-shadow: 0 0 7px color-mix(in srgb, var(--lane-accent) 38%, transparent);
}

.lane-kibo-icon {
  position: relative;
  display: grid;
  width: 21px;
  height: 21px;
  flex: 0 0 21px;
  place-items: center;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--lane-accent) 58%, white 42%);
  border-radius: 3px;
  background: #101817;
  color: #9fd5cb;
  font-size: 9px;
  font-weight: 800;
}

.lane-kibo-command {
  gap: 7px;
}

.lane-curve-mark {
  height: 3px;
  border: 0;
  border-radius: 2px;
  background: currentColor;
  box-shadow: none;
}

.lane-label.system {
  border-color: rgba(185, 164, 121, 0.28);
  background: #1d1b16;
}

.lane-label.enemy {
  border-color: rgba(225, 132, 142, 0.34);
  background: #21191b;
}

.lane-label.kibo {
  border-color: rgba(130, 182, 136, 0.28);
  background: #17201b;
}

.lane-label.kibo,
.lane-label.curve {
  padding: 2px 10px 2px 18px;
}

.lane-label.curve {
  border-color: rgba(118, 149, 177, 0.28);
  background: #161d24;
  color: #a6b7ff;
}

.lane-label[data-lane-kind='tuning-mark-curve'],
.lane-label[data-lane-kind='tuning-mark-empty'] {
  gap: 7px;
  padding: 2px 9px 2px 14px;
  border-color: rgba(184, 171, 132, 0.24);
  background: #191b1c;
  color: var(--lane-accent);
}

.lane-label[data-lane-kind='tuning-mark-curve'] strong,
.lane-label[data-lane-kind='tuning-mark-empty'] strong {
  font-size: 11px;
}

.lane-label[data-lane-kind='tuning-mark-curve'] small,
.lane-label[data-lane-kind='tuning-mark-empty'] small {
  font-size: 9px;
}

.lane-row {
  position: relative;
  min-height: 110px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 0 4px 4px 0;
  background:
    repeating-linear-gradient(
      90deg,
      rgba(255, 255, 255, 0.05) 0,
      rgba(255, 255, 255, 0.05) 1px,
      transparent 1px,
      transparent 10%
    ),
    #14191e;
  overflow: hidden;
}

.lane-row.drop-target {
  border-color: rgba(121, 199, 185, 0.78);
  box-shadow: inset 0 0 0 1px rgba(121, 199, 185, 0.28);
}

.controlled-actor-interval {
  position: absolute;
  inset-block: 0;
  z-index: 0;
  min-width: 1px;
  border-top: 2px solid var(--controlled-actor-accent);
  background: color-mix(
    in srgb,
    var(--controlled-actor-accent) 13%,
    transparent
  );
  pointer-events: none;
}

.lane-row[data-lane-kind='actor-kibo'] {
  background:
    repeating-linear-gradient(
      90deg,
      rgba(130, 182, 136, 0.05) 0,
      rgba(130, 182, 136, 0.05) 1px,
      transparent 1px,
      transparent 10%
    ),
    #111916;
}

.lane-row[data-lane-kind$='curve'] {
  background:
    repeating-linear-gradient(
      90deg,
      rgba(118, 149, 177, 0.06) 0,
      rgba(118, 149, 177, 0.06) 1px,
      transparent 1px,
      transparent 10%
    ),
    #11171d;
}

.lane-row[data-lane-kind='tuning-mark-curve'],
.lane-row[data-lane-kind='tuning-mark-empty'] {
  background:
    repeating-linear-gradient(
      90deg,
      rgba(184, 171, 132, 0.05) 0,
      rgba(184, 171, 132, 0.05) 1px,
      transparent 1px,
      transparent 10%
    ),
    #151819;
}

.timeline-state-curve {
  position: absolute;
  inset: 7px 0;
  color: #a6b7ff;
}

.timeline-state-curve svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.timeline-state-curve polyline {
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}

.timeline-state-curve-node {
  position: absolute;
  z-index: 2;
  width: 8px;
  height: 8px;
  padding: 0;
  border: 2px solid #11171d;
  border-radius: 50%;
  background: currentColor;
  color: inherit;
  transform: translate(-50%, -50%);
  cursor: pointer;
}

.timeline-state-curve-node:hover,
.timeline-state-curve-node:focus-visible,
.timeline-state-curve-node.selected {
  border-color: #ffffff;
  outline: none;
  transform: translate(-50%, -50%) scale(1.375);
}

.timeline-state-curve .timeline-state-curve-cursor {
  fill: #ffffff;
  stroke: currentColor;
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}

.timeline-state-curve.curve-enemyHpDamage {
  color: #ef767a;
}

.timeline-state-curve.curve-enemyToughnessDamage {
  color: #e8c36a;
}

.timeline-state-curve.curve-kiboEnergyChange {
  color: #70d6b7;
}

.lane-row[data-lane-kind='tuning-mark-curve'] .timeline-state-curve {
  inset: 4px 0;
}

.lane-row[data-lane-kind='tuning-mark-curve'] .timeline-state-curve-node {
  width: 7px;
  height: 7px;
  border-width: 1px;
  border-color: #151819;
}

.action-block {
  position: absolute;
  top: 4px;
  display: block;
  box-sizing: border-box;
  container-name: timeline-action;
  container-type: inline-size;
  height: 42px;
  min-width: 1px;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(121, 199, 185, 0.5);
  border-radius: 6px;
  background: linear-gradient(180deg, #274840 0%, #20352f 100%);
  color: #ffffff;
  font-weight: 700;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.28);
  cursor: pointer;
  z-index: 2;
}

.cn-source-action { container-type: normal; container-name: none; min-width: 0; border: 0; border-radius: 2px; box-shadow: inset 0 0 0 1px #547d75; }
.cn-source-action .action-block-copy { inset: 0; line-height: 1.1; text-align: center; pointer-events: none; }
.cn-source-action .action-block-copy strong { text-overflow: clip; font-size: 12px; }
.cn-source-action.cn-timing-pending { opacity: .6; border-style: dashed; }
.cn-source-action.cn-damage-interrupted { box-shadow: inset 0 0 0 1px #ef7373; }
.cn-damage-warning { position: absolute; right: 1px; top: 0; color: #ff9e9e; font-size: 10px; line-height: 12px; pointer-events: none; }

.action-placement-ghost {
  position: absolute;
  z-index: 6;
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px;
  box-sizing: border-box;
  height: 42px;
  min-width: 36px;
  padding: 4px 6px;
  overflow: hidden;
  border: 1px solid #70d6b7;
  border-radius: 5px;
  background: rgba(34, 84, 74, 0.9);
  color: #f3fffd;
  box-shadow: 0 0 0 1px rgba(112, 214, 183, 0.24);
  pointer-events: none;
}

.action-placement-ghost.status-adjustable {
  border-color: #f2c56b;
  background: rgba(101, 78, 31, 0.92);
  box-shadow: 0 0 0 1px rgba(242, 197, 107, 0.24);
}

.action-placement-ghost.status-blocked {
  border-color: #ef767a;
  background: rgba(105, 39, 44, 0.92);
  box-shadow: 0 0 0 1px rgba(239, 118, 122, 0.24);
}

.action-placement-ghost.status-unresolved {
  border-color: #9aa7b0;
  background: rgba(62, 71, 78, 0.92);
}

.action-placement-ghost img {
  width: 18px;
  height: 18px;
  object-fit: cover;
}

.action-placement-ghost strong {
  min-width: 0;
  overflow: hidden;
  font-size: 10px;
  line-height: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.action-placement-ghost small {
  color: inherit;
  font-size: 9px;
  opacity: 0.78;
}

.action-block.cursor-active {
  border-color: rgba(255, 255, 255, 0.92);
  box-shadow:
    0 0 0 2px rgba(121, 199, 185, 0.28),
    0 12px 30px rgba(0, 0, 0, 0.28);
}

.cooldown-window {
  position: absolute;
  z-index: 3;
  display: grid;
  box-sizing: border-box;
  min-width: 16px;
  height: 16px;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px;
  padding: 1px 5px 1px 2px;
  overflow: hidden;
  border: 1px solid rgba(242, 179, 102, 0.72);
  border-radius: 3px;
  background: #493b2b;
  color: #fff3dc;
  cursor: pointer;
  font: inherit;
  font-size: 9px;
  letter-spacing: 0;
  text-align: left;
}

.cn-review-hit {
  position: absolute;
  z-index: 5;
  display: grid;
  place-items: center;
  transform: translateX(-50%);
  min-width: 16px;
  height: 14px;
  padding: 0 2px;
  border: 0;
  background: transparent;
  color: #ffd3bb;
  font: inherit;
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
}

.cn-review-hit::before {
  position: absolute;
  width: 7px;
  height: 7px;
  border: 1px solid #ffbd9a;
  border-radius: 1px;
  background: #a94a38;
  transform: rotate(45deg);
  content: '';
}

.cn-review-recorded-event::before{border-color:#acd9e3;background:#447888;transform:none;border-radius:50%}

.cn-review-hit span {
  position: relative;
  padding: 0 3px;
  background: #542c29;
  border-radius: 3px;
}

.cn-review-hit.selected,
.cn-review-interaction:focus-visible,
.cooldown-window.cn-review-selected {
  outline: 2px solid #ffe2ad;
  outline-offset: 1px;
}

.cn-live-drag .cn-review-interaction {
  opacity: 0.3;
  pointer-events: none;
}

.cooldown-window.cn-review-interaction,
.effect-interval.cn-review-interaction {
  min-width: 3px;
}

.cooldown-window:hover,
.cooldown-window:focus {
  border-color: rgba(255, 255, 255, 0.9);
  outline: none;
}

.cooldown-window-glyph {
  display: inline-grid;
  width: 20px;
  height: 12px;
  place-items: center;
  border-radius: 2px;
  background: rgba(8, 12, 16, 0.38);
  color: #ffd291;
  font-size: 8px;
  font-weight: 900;
  line-height: 1;
}

.cooldown-window-label {
  min-width: 0;
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cooldown-window small {
  color: #ffd9a4;
  font-size: 8px;
  white-space: nowrap;
}

.effect-interval {
  position: absolute;
  z-index: 4;
  display: grid;
  box-sizing: border-box;
  min-width: 14px;
  height: 16px;
  grid-template-columns: 15px minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px;
  padding: 1px 5px 1px 2px;
  overflow: hidden;
  border: 1px solid rgba(126, 176, 255, 0.58);
  border-radius: 3px;
  background: #263848;
  color: #edf5ff;
  cursor: pointer;
  font: inherit;
  font-size: 10px;
  letter-spacing: 0;
  text-align: left;
}

.effect-interval.target-enemy {
  border-color: rgba(225, 132, 142, 0.62);
  background: #493037;
  color: #fff0f2;
}

.effect-interval.active {
  border-style: dashed;
}

.effect-interval.persistent {
  border-right-width: 3px;
}

.effect-interval:hover,
.effect-interval:focus {
  border-color: rgba(255, 255, 255, 0.9);
  outline: none;
}

.effect-interval.selected {
  border-color: #f2b366;
  box-shadow:
    0 0 0 2px rgba(242, 179, 102, 0.24),
    0 4px 12px rgba(0, 0, 0, 0.28);
}

.effect-interval-glyph {
  display: inline-grid;
  width: 14px;
  height: 14px;
  place-items: center;
  border: 1px solid rgba(255, 255, 255, 0.32);
  border-radius: 2px;
  background: rgba(8, 12, 16, 0.42);
  font-size: 9px;
  font-weight: 800;
  line-height: 1;
}

.effect-interval-label {
  min-width: 0;
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.effect-interval-meta {
  display: inline-flex;
  min-width: 0;
  gap: 3px;
  overflow: hidden;
}

.effect-interval small {
  color: #ffe1a8;
  font-size: 9px;
  font-weight: 800;
  white-space: nowrap;
}

.effect-lifecycle-marker {
  position: absolute;
  bottom: 0;
  width: 3px;
  height: 6px;
  background: #79c7b9;
  transform: translateX(-1.5px);
}

.effect-lifecycle-marker.consume,
.effect-lifecycle-marker.event-effect_removed,
.effect-lifecycle-marker.event-effect_expired {
  background: #ff8792;
}

.action-block:hover,
.action-block:focus {
  border-color: rgba(255, 255, 255, 0.8);
  outline: none;
}

.action-block.multi-selected {
  border-color: rgba(121, 199, 185, 0.72);
  background: linear-gradient(180deg, #2b5148 0%, #223d37 100%);
}

.action-block.selected {
  box-shadow:
    0 0 0 2px rgba(121, 199, 185, 0.3),
    0 12px 30px rgba(0, 0, 0, 0.28);
}

.action-block.derived-readonly {
  border-style: dashed;
  border-color: rgba(242, 179, 102, 0.74);
  background: #3d352b;
  cursor: default;
}

.action-block.derived-readonly.selected {
  box-shadow:
    0 0 0 2px rgba(242, 179, 102, 0.24),
    0 8px 20px rgba(0, 0, 0, 0.24);
}

.action-block.batch-selected {
  border-color: rgba(121, 199, 185, 0.92);
  box-shadow:
    0 0 0 2px rgba(121, 199, 185, 0.2),
    0 12px 30px rgba(0, 0, 0, 0.28);
}

.action-block.edit-focused {
  border-color: rgba(242, 179, 102, 0.9);
  box-shadow:
    0 0 0 3px rgba(242, 179, 102, 0.22),
    0 12px 30px rgba(0, 0, 0, 0.28);
}

.cn-drag-feedback { height: 40px; flex: none; box-sizing: border-box; display: flex; align-items: center; gap: 6px; padding: 4px 10px; color: #a9c9c4; font-size: 12px; }
.cn-drag-feedback svg { width: 16px; height: 16px; flex-shrink: 0; }
.cn-drag-feedback span { overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.cn-drag-feedback.blocked { color: #ffd3bd; background: #4b2925; border-left: 3px solid #ff8d70; }
.cn-drag-feedback.ready { color: #b2f1df; }
.cn-drag-feedback.pending-warning { color: #f2d7a4; background: #393126; }
.cn-live-drag .cn-source-action { transition: none; }
.cn-live-drag .cn-source-action.primary-dragging { transition: none; }
.cn-live-drag .cn-source-action.cn-timing-pending { opacity: 1; }
.cn-live-drag .cn-preview-changed { box-shadow: 0 0 0 1px #8de4cf; }
.cn-live-drag .cn-preview-conflict, .compact-planning .action-block.cn-preview-conflict { border-color: #ff8d70; box-shadow: 0 0 0 1px #ff8d70; }
.cn-preview-insert { pointer-events: none; opacity: 0.8; border-style: dashed; }
@media (prefers-reduced-motion: reduce) { .cn-live-drag .cn-source-action { transition: none; } }

.action-block.dragging {
  cursor: grabbing;
}

.action-block.resizing {
  cursor: ew-resize;
}

.action-block.has-result-edit {
  padding-right: 0;
}

.action-kind-icon {
  width: 16px;
  height: 16px;
  color: #baf1e6;
}

.action-block > .action-kind-icon {
  position: absolute;
  top: 50%;
  left: 5px;
  transform: translateY(-50%);
}

.action-image-icon {
  width: 26px;
  height: 26px;
  object-fit: contain;
  border-radius: 4px;
  background: rgba(4, 10, 14, 0.46);
}

.action-block-copy {
  position: absolute;
  inset: 4px 4px 4px 37px;
  display: grid;
  min-width: 0;
  gap: 1px;
  align-content: center;
}

.action-block.has-result-edit .action-block-copy {
  right: 46px;
}

.action-block-copy strong,
.action-block small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.action-block-copy strong {
  font-size: 11px;
}

.action-block small {
  color: #b8d8d2;
  font-size: 9px;
  font-weight: 500;
}

.timeline-action-result-edit-button {
  position: absolute;
  top: 50%;
  right: 22px;
  display: inline-flex;
  width: 20px;
  height: 20px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(121, 199, 185, 0.56);
  border-radius: 4px;
  background: rgba(10, 18, 22, 0.68);
  color: #dff6f1;
  transform: translateY(-50%);
}

.timeline-action-result-edit-button:hover,
.timeline-action-result-edit-button:focus {
  border-color: rgba(255, 255, 255, 0.82);
  background: rgba(121, 199, 185, 0.24);
  outline: none;
}

.timeline-action-result-edit-button:disabled {
  cursor: not-allowed;
  opacity: 0.46;
}

.timeline-action-result-edit-icon {
  width: 13px;
  height: 13px;
}

.action-block.has-result-edit .overlap-badge,
.action-block.has-result-edit .auto-delay-badge {
  right: 46px;
}

.action-block .overlap-badge {
  position: absolute;
  top: 4px;
  right: 22px;
  display: inline-flex;
  width: auto;
  max-width: 30px;
  height: 16px;
  align-items: center;
  justify-content: center;
  padding: 0 3px;
  border: 1px solid rgba(255, 214, 214, 0.5);
  border-radius: 3px;
  background: rgba(245, 108, 108, 0.28);
  color: #ffdede;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
}

.action-block .auto-delay-badge {
  position: absolute;
  right: 22px;
  bottom: 4px;
  display: inline-flex;
  width: auto;
  max-width: 30px;
  height: 16px;
  align-items: center;
  justify-content: center;
  padding: 0 3px;
  border: 1px solid rgba(255, 230, 190, 0.52);
  border-radius: 3px;
  background: rgba(230, 162, 60, 0.3);
  color: #ffe0ad;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
}

.action-block.type-resource {
  border-color: rgba(155, 196, 120, 0.5);
  background: linear-gradient(180deg, #354d2e 0%, #273923 100%);
}

.action-block.type-kiboEvent {
  border-color: rgba(130, 182, 136, 0.62);
  background: linear-gradient(180deg, #294535 0%, #20362b 100%);
}

.action-block.type-enemyEvent,
.action-block.type-annotation,
.action-block.type-wait {
  border-color: rgba(185, 164, 121, 0.45);
  background: linear-gradient(180deg, #4a4029 0%, #352f21 100%);
}

.action-block.overlap {
  border-color: rgba(245, 108, 108, 0.82);
  background: linear-gradient(180deg, #5a3334 0%, #3b272b 100%);
  box-shadow:
    0 0 0 2px rgba(245, 108, 108, 0.18),
    0 12px 30px rgba(0, 0, 0, 0.28);
}

.action-block.auto-delayed {
  border-color: rgba(230, 162, 60, 0.78);
}

.action-block.readiness-blocked {
  border-color: rgba(245, 108, 108, 0.92);
  background: linear-gradient(180deg, #543033 0%, #3f2528 100%);
}

.action-block.readiness-unresolved {
  border-color: rgba(242, 179, 102, 0.76);
  background: linear-gradient(180deg, #4b4231 0%, #393225 100%);
}

.duration-handle {
  position: absolute;
  top: 7px;
  right: 5px;
  width: 12px;
  height: calc(100% - 14px);
  border: 0;
  border-left: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 3px;
  background: linear-gradient(
    90deg,
    transparent 0 3px,
    rgba(255, 255, 255, 0.48) 3px 4px,
    transparent 4px 7px
  );
  cursor: ew-resize;
}

.duration-handle:focus {
  outline: 1px solid rgba(255, 255, 255, 0.8);
  outline-offset: 1px;
}

@container timeline-action (max-width: 44px) {
  .action-block-copy,
  .timeline-action-result-edit-button,
  .duration-handle,
  .overlap-badge,
  .auto-delay-badge {
    display: none;
  }

  .action-block > .action-kind-icon {
    left: 50%;
    width: 20px;
    height: 20px;
    transform: translate(-50%, -50%);
  }
}

.empty-lane {
  margin: 12px 18px;
  padding: 24px;
  border: 1px dashed rgba(255, 255, 255, 0.12);
  border-radius: 6px;
  color: #8f9aa3;
  text-align: center;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  padding: 0 18px 16px;
  color: #b8c0c7;
  font-size: 12px;
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.legend i {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}

.legend-action {
  background: #79c7b9;
}

.legend-damage {
  background: #e6a23c;
}

.legend-state {
  border: 1px solid rgba(255, 255, 255, 0.62);
  background: #dff9f3;
  transform: rotate(45deg) scale(0.82);
}

.legend-effect {
  border: 1px solid #7eb0ff;
  background: #263848;
}

.legend-system {
  background: #b9a479;
}

.legend-overlap {
  background: #f56c6c;
}

.legend-cooldown {
  height: 5px !important;
  background: #f2b366;
}

.legend-blocked {
  border: 1px solid #f56c6c;
  background: #543033;
}

.legend-delay {
  background: #e6a23c;
}

.warning {
  color: #efc574;
}

@media (max-width: 760px) {
  .panel-title {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .timeline-tools {
    width: 100%;
    flex-wrap: nowrap;
    margin-left: 0;
    padding-bottom: 2px;
    overflow-x: auto;
  }

  .timeline-entry-palette-menu {
    right: auto;
    left: 0;
    width: min(190px, calc(100vw - 44px));
  }

  .zoom-slider {
    flex: 1;
    min-width: 120px;
  }

  .timeline-scale {
    grid-template-columns: 132px minmax(0, 1fr);
  }

  .timeline-shell {
    grid-template-columns: 132px minmax(0, 1fr);
  }

  .lane-label {
    gap: 6px;
    padding: 5px 7px;
  }

  .lane-label[data-lane-kind='actor-action'] {
    min-height: 164px;
    padding-right: 5px;
    padding-bottom: 92px;
    padding-left: 5px;
  }

  .lane-label:not([data-lane-kind='actor-action']) .lane-avatar {
    width: 34px;
    height: 34px;
    flex-basis: 34px;
  }

  .lane-label[data-lane-kind='actor-action'] .lane-avatar {
    width: 32px;
    height: 32px;
    flex-basis: 32px;
  }

  .lane-loadout-rack {
    right: 4px;
    left: 4px;
    gap: 3px;
    height: 82px;
  }

  .lane-identity-copy strong {
    font-size: 11px;
  }

  .lane-identity-copy small,
  .lane-subtrack-copy small {
    font-size: 9px;
  }

  .lane-slot-index {
    display: none;
  }
}
.timeline-panel.compact-planning {
  --timeline-label-width: 198px;
  --timeline-scrollbar-clearance-height: 8px;
  position: relative;
  border-color: var(--line-strong);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
}
.compact-planning .panel-title {
  flex: 0 0 auto;
  height: auto;
  min-height: 36px;
  padding: 4px 6px;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
  color: var(--ink);
  gap: 4px;
}
.compact-planning .panel-icon { color: var(--focus); }
.compact-planning .panel-title h2 { white-space: nowrap; color: var(--ink); font-family: var(--f-display); font-size: 13px; }
.compact-planning .timeline-tools {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: flex-end;
  gap: 3px 4px;
  overflow: visible;
}
.compact-planning .timeline-cursor-readout {
  min-width: 60px;
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 11px;
  font-weight: 600;
}
.compact-planning .icon-control {
  background: var(--surface);
  border-color: var(--line-strong);
  color: var(--ink);
}
.compact-planning .icon-control:hover:not(:disabled) {
  border-color: var(--focus);
  color: var(--focus);
  background: var(--focus-soft);
  filter: none;
}
.compact-planning .icon-control.active {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
  box-shadow: none;
}
.compact-planning .playback-rate-select,
.compact-planning .timeline-duration-control select {
  padding: 0 14px 0 5px;
  background: var(--surface);
  border-color: var(--line-field);
  color: var(--ink);
  font-family: var(--f-mono);
}
.compact-planning .cn-sr-only {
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
.compact-planning .cn-toolbar-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-ctl, 4px);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
}
.compact-planning .cn-toolbar-pill:hover,
.compact-planning .cn-toolbar-pill:focus-visible {
  border-color: var(--focus);
  background: var(--focus-soft);
}
.compact-planning .cn-pill-prefix {
  font-family: var(--f-sans);
  color: var(--muted);
  font-size: 11px;
}
.compact-planning .cn-pill-caret {
  color: var(--muted);
  font-size: 10px;
}
.compact-planning .cn-duration-popover-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}
.compact-planning .cn-duration-popover {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 60;
  min-width: 84px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card, 6px);
  background: var(--surface);
  box-shadow: 0 8px 20px rgba(26, 24, 21, 0.16);
}
.compact-planning .cn-duration-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px;
  border: 0;
  border-radius: var(--r-btn, 4px);
  background: transparent;
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 11px;
  text-align: left;
  cursor: pointer;
}
.compact-planning .cn-duration-option:hover {
  background: var(--wash, var(--panel));
}
.compact-planning .cn-duration-option.active {
  background: var(--focus-soft);
  color: var(--focus);
  font-weight: 700;
}
.compact-planning .timeline-duration-control {
  color: var(--muted);
}
.compact-planning .playback-range-mode {
  background: var(--surface);
  border-color: var(--line-strong);
}
.compact-planning .playback-range-mode button {
  color: var(--muted);
}
.compact-planning .playback-range-mode button.active {
  background: var(--sel);
  color: var(--on-sel);
}
.compact-planning .zoom-slider { width: 42px; min-width: 0; accent-color: var(--focus); }
.compact-planning .zoom-value { min-width: 22px; color: var(--body); font-family: var(--f-mono); font-size: 11px; }
.compact-planning .controlled-actor-readout {
  min-width: 0;
  max-width: 88px;
  padding: 2px 5px;
  border-color: var(--line-strong);
  background: var(--surface);
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
}
.compact-planning .cn-switch-marker span {
  background: var(--warn-soft);
  border: 1px solid var(--warn);
  color: var(--warn);
}
.compact-planning .timeline-scale,
.compact-planning .timeline-shell { grid-template-columns: var(--timeline-label-width) minmax(0, 1fr); }
.compact-planning .timeline-scale {
  padding: 3px var(--cn-scale-right-gutter, 0px) 0 0;
  overflow-y: hidden;
  scrollbar-gutter: auto;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  --timeline-tick-height: 20px;
}
.compact-planning .scale-spacer { border-right: 1px solid var(--line); }
.compact-planning .timeline-scale-cursor { background: var(--mark); box-shadow: none; }
.compact-planning .timeline-shell {
  flex: 0 1 auto;
  min-height: 0;
  margin: 0;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-gutter: auto;
  background: var(--surface);
  scrollbar-color: var(--line-strong) var(--panel);
  scrollbar-width: thin;
}
.compact-planning .timeline-shell.is-shell-grow {
  flex: 1 1 auto;
}
.compact-planning .timeline-viewport {
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.compact-planning .timeline-viewport::-webkit-scrollbar {
  width: 0;
  height: 0;
  display: none;
}
.compact-planning .timeline-shell::-webkit-scrollbar {
  width: 8px;
  height: 0;
}
.compact-planning .timeline-shell::-webkit-scrollbar-track {
  background: var(--panel);
}
.compact-planning .timeline-shell::-webkit-scrollbar-thumb {
  background: var(--line-strong);
  border-radius: 4px;
}
.compact-planning .lane-labels,
.compact-planning .timeline-lane {
  gap: 0;
}
.compact-planning .cn-unified-hscroll {
  display: grid;
  grid-template-columns: var(--timeline-label-width) minmax(0, 1fr);
  padding-right: var(--cn-scale-right-gutter, 0px);
  flex: 0 0 auto;
  height: 14px;
  border-top: 1px solid var(--line);
  background: var(--panel);
}
.compact-planning .cn-unified-hscroll-spacer {
  border-right: 1px solid var(--line);
  background: var(--panel);
}
.compact-planning .cn-unified-hscroll-viewport {
  overflow-x: auto;
  overflow-y: hidden;
  height: 14px;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) var(--panel);
}
.compact-planning .cn-unified-hscroll-viewport::-webkit-scrollbar {
  height: 10px;
}
.compact-planning .cn-unified-hscroll-viewport::-webkit-scrollbar-track {
  background: var(--panel);
}
.compact-planning .cn-unified-hscroll-viewport::-webkit-scrollbar-thumb {
  background: var(--line-strong);
  border-radius: 5px;
  border: 2px solid var(--panel);
}
.compact-planning .cn-unified-hscroll-viewport::-webkit-scrollbar-thumb:hover {
  background: var(--muted);
}
.compact-planning .cn-unified-hscroll-track {
  height: 1px;
}
.compact-planning .timeline-scrollbar-clearance {
  display: none;
}
.compact-planning .lane-label {
  box-sizing: border-box;
  border-top: 0;
  border-radius: 0;
  background: var(--panel);
  border-color: var(--line);
  color: var(--ink);
}
.compact-planning .lane-label[data-lane-kind='actor-action'] {
  padding: 0;
  border-inline-width: 0;
  align-items: stretch;
  overflow: hidden;
  box-shadow: inset -1px 0 0 var(--line);
}
.compact-planning .lane-label[data-lane-kind='actor-action'] :deep(.lane-reorder-rail) {
  border-inline-start: 3px solid var(--lane-accent, var(--line));
}
.compact-planning .cn-lane-identity-inline {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
}
.compact-planning .cn-lane-identity-inline .lane-avatar {
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  font-size: 13px;
}
.compact-planning .cn-lane-identity-inline .lane-identity-copy {
  flex: 1 1 auto;
  min-width: 0;
  text-align: left;
  padding: 0;
}
.compact-planning .cn-lane-identity-inline .lane-identity-copy strong {
  display: block;
  font-size: 12px;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.compact-planning .cn-lane-identity-inline .lane-empty-name {
  font-size: 11px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.compact-planning[data-cn-track-density='compact'] .cn-lane-identity-inline .lane-avatar {
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  font-size: 11px;
}
.compact-planning .lane-label.is-reorder-dragging,
.compact-planning .lane-row.is-reorder-dragging {
  background: color-mix(in srgb, var(--mark) 6%, var(--panel) 94%);
  opacity: 0.35;
}
.compact-planning .lane-label.is-reorder-dragging {
  outline: 1px dashed var(--line-strong);
  outline-offset: -1px;
}
.compact-planning .lane-label.is-reorder-drop-before,
.compact-planning .lane-label.is-reorder-drop-after {
  position: relative;
  overflow: visible;
  z-index: 4;
}
.compact-planning .lane-row.is-reorder-drop-before,
.compact-planning .lane-row.is-reorder-drop-after {
  position: relative;
  overflow: visible;
  z-index: 4;
}
.compact-planning .lane-label.is-reorder-drop-before::before,
.compact-planning .lane-row.is-reorder-drop-before::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--mark);
  z-index: 15;
  pointer-events: none;
}
.compact-planning .lane-label.is-reorder-drop-before::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--mark);
  z-index: 16;
  pointer-events: none;
}
.compact-planning .lane-label.is-reorder-drop-after::before,
.compact-planning .lane-row.is-reorder-drop-after::before {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--mark);
  z-index: 15;
  pointer-events: none;
}
.compact-planning .lane-label.is-reorder-drop-after::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--mark);
  z-index: 16;
  pointer-events: none;
}
.cn-slot-reorder-ghost {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 9999;
  pointer-events: none;
  will-change: transform;
  display: flex;
  align-items: stretch;
  box-sizing: border-box;
  border: 1px solid var(--line-strong, #c9bcae);
  border-left: 3px solid var(--ghost-accent, var(--mark, #c23b3d));
  border-radius: 6px;
  background: var(--surface, #fbf8f1);
  color: var(--ink, #1e1915);
  opacity: 0.86;
  box-shadow: 0 10px 26px rgba(24, 20, 16, 0.22), 0 2px 6px rgba(24, 20, 16, 0.12);
  font-family: var(--f-sans, inherit);
  overflow: hidden;
}
.cn-slot-reorder-ghost[data-theme='dark'] {
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.32);
}
.cn-reorder-ghost-rail {
  width: 18px;
  flex: 0 0 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-right: 1px solid var(--line, #e3d9cc);
  background: color-mix(in srgb, var(--panel, #f4eee3) 80%, var(--wash, #ede5d8) 20%);
  color: var(--mark, #c23b3d);
}
.cn-reorder-ghost-rail svg {
  fill: currentColor;
  display: block;
}
.cn-reorder-ghost-body {
  flex: 1 1 auto;
  min-width: 0;
  padding: 5px 8px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 2px;
}
.cn-reorder-ghost-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 10px;
  line-height: 1.1;
  font-family: var(--f-mono, monospace);
}
.cn-reorder-ghost-energy {
  color: var(--ink, #1e1915);
  font-weight: 600;
}
.cn-reorder-ghost-lv {
  color: var(--muted, #766a5c);
}
.cn-reorder-ghost-id {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.cn-reorder-ghost-avatar {
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  border-radius: 50%;
  overflow: hidden;
  border: 1px solid var(--line-strong, #c9bcae);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  background: var(--panel, #f4eee3);
  color: var(--ink, #1e1915);
}
.cn-reorder-ghost-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.cn-reorder-ghost-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink, #1e1915);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cn-reorder-ghost-hint {
  font-size: 10px;
  color: var(--mark, #c23b3d);
  font-weight: 600;
  letter-spacing: 0.01em;
}
.compact-planning .lane-label.is-empty-kibo {
  padding-block: 1px;
  overflow: hidden;
}
.compact-planning .lane-label.is-empty-kibo .lane-kibo-icon {
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  font-size: 11px;
}
.compact-planning .lane-label.is-empty-kibo .lane-subtrack-copy {
  display: grid;
  align-content: center;
  gap: 1px;
  line-height: 1.15;
}
.compact-planning .lane-label.is-empty-kibo .lane-subtrack-copy strong {
  font-size: 12px;
  line-height: 14px;
}
.compact-planning .lane-label.is-empty-kibo .lane-subtrack-copy small {
  font-size: 10.5px;
  line-height: 13px;
}
.compact-planning .lane-label small,
.compact-planning .lane-identity-copy small,
.compact-planning .lane-subtrack-copy small { color: var(--muted); }
.compact-planning .lane-identity-copy strong,
.compact-planning .lane-subtrack-copy strong { color: var(--ink); }
.compact-planning .lane-label.identity:hover,
.compact-planning .lane-label.identity:focus-visible,
.compact-planning .lane-label.identity.active {
  border-color: var(--focus);
  background: color-mix(in srgb, var(--lane-accent, var(--focus)) 14%, var(--panel) 86%);
  color: var(--ink);
}
.compact-planning .lane-label.identity.controlled-actor {
  border-color: var(--lane-accent, var(--focus));
  background: color-mix(in srgb, var(--lane-accent, var(--focus)) 18%, var(--panel) 82%);
  color: var(--ink);
}
.compact-planning .lane-avatar,
.compact-planning .lane-kibo-icon {
  border-color: var(--line-strong);
  background: var(--surface);
  color: var(--ink);
}
.compact-planning .lane-avatar-command { width: 34px; height: 34px; flex-basis: 34px; }
.compact-planning .lane-slot-index { display: none; }
.compact-planning .lane-identity-content { display: grid; justify-items: start; gap: 4px; }
.compact-planning .lane-identity-command { width: 100%; color: var(--ink); }
.compact-planning .lane-empty-name { color: var(--muted); font-size: 12px; }
.compact-planning .empty-avatar { border-style: dashed; background: var(--surface); color: var(--muted); border-color: var(--line-field); }
.compact-planning .lane-avatar:focus-within, .compact-planning .lane-kibo-icon:focus-within {
  outline: var(--focus-ring);
  outline-offset: 1px;
}
.compact-planning .lane-avatar :deep(select:not(.cn-sr-only)),
.compact-planning .lane-kibo-icon :deep(select:not(.cn-sr-only)),
.compact-planning .lane-avatar :deep(.cn-entity-picker-trigger),
.compact-planning .lane-kibo-icon :deep(.cn-entity-picker-trigger) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.compact-planning .lane-kibo-command { flex: 1 1 auto; cursor: default; }
.cn-pet-energy-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-height: 20px;
  padding: 1px 4px;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink);
  font: 600 10px var(--f-mono);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
}
.cn-pet-energy-pill span { color: var(--warn); }
.cn-pet-energy-pill:enabled:hover { border-color: var(--mark); color: var(--mark); }
.cn-pet-energy-pill:disabled { color: var(--muted); cursor: default; }
.cn-pet-energy-pill:focus-visible, .cn-pet-energy-dialog button:focus-visible { outline: var(--focus-ring); }
.cn-pet-energy-backdrop {
  position: fixed;
  inset: 0;
  z-index: 3200;
  display: grid;
  place-items: center;
  background: var(--overlay-backdrop);
}
.cn-pet-energy-dialog {
  box-sizing: border-box;
  width: min(340px, calc(100vw - 24px));
  padding: 14px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-dialog);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  box-shadow: 0 18px 42px -12px rgb(0 0 0 / .45);
}
.cn-pet-energy-dialog header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.cn-pet-energy-dialog h3 { margin: 0; font-size: 14px; }
.cn-pet-energy-dialog header button {
  padding: 2px 6px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  cursor: pointer;
}
.cn-special-resource-hint {
  margin: -4px 0 10px;
  font-size: 11px;
  color: var(--muted);
}
.cn-special-resource-error {
  margin: 8px 0 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--mark-deep);
}
.cn-special-resource-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
.cn-special-resource-btn {
  min-width: 60px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 12px;
  cursor: pointer;
}
.cn-special-resource-btn.is-primary {
  border-color: var(--cn-special);
  background: var(--cn-special);
  color: var(--cn-on-special);
  font-weight: 600;
}
.cn-special-resource-btn:hover {
  border-color: var(--ink);
}
.compact-planning .lane-kibo-icon { width: 30px; height: 30px; flex: 0 0 30px; font-size: 12px; }
.compact-planning .lane-kibo-command:hover { outline: none; }
.compact-planning .lane-kibo-icon:has(select:enabled):hover,
.compact-planning .lane-kibo-icon:has(.cn-entity-picker-trigger:enabled):hover { border-color: var(--focus); }
.compact-planning .lane-kibo-icon:has(select:disabled),
.compact-planning .lane-kibo-icon:has(.cn-entity-picker-trigger:disabled) { opacity: .48; }
.compact-planning .lane-kibo-icon select:disabled,
.compact-planning .lane-kibo-icon :deep(.cn-entity-picker-trigger:disabled) { cursor: default; }
.compact-planning .lane-kibo-command button {
  padding: 0; border: 0; background: transparent; color: inherit; text-align: left; font: inherit; cursor: pointer;
}
.compact-planning .lane-kibo-command button:disabled { cursor: default; color: var(--muted); }
.compact-planning .lane-kibo-command button:enabled:hover { color: var(--focus); }
.lane-build-command {
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  padding: 2px 6px;
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  white-space: nowrap;
}
.lane-build-command:hover, .lane-build-command:focus-visible { border-color: var(--focus); color: var(--focus); }
.compact-planning .lane-row {
  box-sizing: border-box;
  border-top: 0;
  border-radius: 0;
  border-bottom: 1px solid var(--line);
  background: repeating-linear-gradient(90deg, var(--line) 0 1px, transparent 1px var(--timeline-grid-step)), var(--surface);
}
.compact-planning .lane-label,
.compact-planning .lane-row {
  transition: height 160ms ease-out, min-height 160ms ease-out;
}
.compact-planning .action-block {
  transition: top 160ms ease-out, height 160ms ease-out;
}
.compact-planning :deep(.switch-event-marker) {
  transition: top 160ms ease-out;
}
.compact-planning .lane-row[data-lane-kind='actor-action'] :deep(.cn-cd-rail) {
  top: auto;
  bottom: var(--cn-cd-bottom, 7px);
  height: var(--cn-cd-height, 13px);
  transition: bottom 160ms ease-out, height 160ms ease-out;
}
.compact-planning .lane-row[data-lane-kind='actor-action'] :deep(.cn-cd-rail.compact) {
  top: auto;
  bottom: var(--cn-cd-bottom, 6px);
  height: var(--cn-cd-height, 10px);
}
.compact-planning .lane-row[data-lane-kind='actor-kibo'] :deep(.cn-cd-rail.is-kibo) {
  top: auto;
  bottom: var(--cn-cd-bottom, 4px);
  height: var(--cn-cd-height, 12px);
  transition: bottom 160ms ease-out, height 160ms ease-out;
}
.compact-planning .lane-row[data-lane-kind='actor-kibo'] :deep(.cn-cd-rail.is-kibo.compact) {
  top: auto;
  bottom: var(--cn-cd-bottom, 3px);
  height: var(--cn-cd-height, 9px);
}
@media (prefers-reduced-motion: reduce) {
  .compact-planning .lane-label,
  .compact-planning .lane-row,
  .compact-planning .action-block,
  .compact-planning :deep(.switch-event-marker),
  .compact-planning .cn-review-hit.cn-hit-diamond,
  .compact-planning .lane-row :deep(.cn-cd-rail) {
    transition: none;
  }
}
.compact-planning .cn-library-align-line {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 7;
  width: 0;
  border-left: 2px solid var(--mark);
  pointer-events: none;
}
.cn-kill-time-line {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: auto;
  width: 0;
  pointer-events: none;
}
.cn-kill-time-stem {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 1;
  width: 0;
  border-left: 1.5px dashed var(--mark);
  pointer-events: none;
}
.cn-kill-time-badge {
  position: absolute;
  top: 2px;
  left: 4px;
  z-index: 6;
  padding: 1px 5px;
  border-radius: 3px;
  background: var(--mark);
  color: #ffffff;
  font: 700 9px/13px var(--f-mono);
  white-space: nowrap;
  pointer-events: none;
  box-shadow: 0 1px 4px rgba(26, 24, 21, 0.22);
}
.cn-kill-time-line.label-before .cn-kill-time-badge {
  left: auto;
  right: 4px;
}
.cn-kill-time-line.badge-dropped .cn-kill-time-badge {
  top: 18px;
}
.cn-kill-time-line.is-badge-hidden .cn-kill-time-badge {
  display: none;
}
:global([data-theme='dark'] .timeline-panel .cn-kill-time-badge) {
  color: #161010;
}
.compact-planning .cn-library-align-pill {
  position: absolute;
  top: 1px;
  left: 4px;
  padding: 1px 5px;
  border-radius: 3px;
  background: var(--mark);
  color: #ffffff;
  font: 700 10px/14px var(--f-mono);
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(26, 24, 21, 0.22);
}
.compact-planning .cn-library-align-line.label-before .cn-library-align-pill {
  left: auto;
  right: 4px;
}
.compact-planning .cn-library-align-line.is-snap-safe {
  border-left-color: #0f766e;
}
.compact-planning .cn-library-align-line.is-snap-safe .cn-library-align-pill {
  background: #0f766e;
  color: #ffffff;
}
.compact-planning .cn-library-align-line.is-snap-effectSafe {
  border-left-color: #1d4ed8;
}
.compact-planning .cn-library-align-line.is-snap-effectSafe .cn-library-align-pill {
  background: #1d4ed8;
  color: #ffffff;
}
.compact-planning .cn-library-align-line.is-snap-cooldownReady {
  border-left-color: #0369a1;
}
.compact-planning .cn-library-align-line.is-snap-cooldownReady .cn-library-align-pill {
  background: #0369a1;
  color: #ffffff;
}
.compact-planning .cn-library-align-line.is-snap-switchHandoff {
  border-left-color: #6d28d9;
}
.compact-planning .cn-library-align-line.is-snap-switchHandoff .cn-library-align-pill {
  background: #6d28d9;
  color: #ffffff;
}
.compact-planning .cn-library-align-line.is-snap-earliest {
  border-left-color: #c2410c;
}
.compact-planning .cn-library-align-line.is-snap-earliest .cn-library-align-pill {
  background: #c2410c;
  color: #ffffff;
}
.compact-planning .cn-library-align-line.is-snap-sustained {
  border-left-color: #854d0e;
}
.compact-planning .cn-library-align-line.is-snap-sustained .cn-library-align-pill {
  background: #854d0e;
  color: #ffffff;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-pill) {
  color: #161010;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-safe) {
  border-left-color: #2dd4bf;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-safe .cn-library-align-pill) {
  background: #2dd4bf;
  color: #0f1716;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-effectSafe) {
  border-left-color: #60a5fa;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-effectSafe .cn-library-align-pill) {
  background: #60a5fa;
  color: #0f172a;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-cooldownReady) {
  border-left-color: #38bdf8;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-cooldownReady .cn-library-align-pill) {
  background: #38bdf8;
  color: #0b1929;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-switchHandoff) {
  border-left-color: #c084fc;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-switchHandoff .cn-library-align-pill) {
  background: #c084fc;
  color: #1a0d2e;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-earliest) {
  border-left-color: #fb923c;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-earliest .cn-library-align-pill) {
  background: #fb923c;
  color: #1c1208;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-sustained) {
  border-left-color: #facc15;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-sustained .cn-library-align-pill) {
  background: #facc15;
  color: #1c1604;
}
.cn-handoff-ruler {
  --handoff-safe: #0f766e;
  --handoff-effect-safe: #1d4ed8;
  --handoff-cooldown: #0369a1;
  --handoff-switch: #6d28d9;
  --handoff-earliest: #c2410c;
  --handoff-sustained: #854d0e;
  --handoff-on-badge: #ffffff;
  position: absolute;
  inset: 0;
  z-index: 10;
  pointer-events: none;
  overflow: visible;
}
:global([data-theme='dark'] .timeline-panel .cn-handoff-ruler),
:global([data-theme='dark'] .cn-handoff-ruler) {
  --handoff-safe: #2dd4bf;
  --handoff-effect-safe: #60a5fa;
  --handoff-cooldown: #38bdf8;
  --handoff-switch: #c084fc;
  --handoff-earliest: #fb923c;
  --handoff-sustained: #facc15;
  --handoff-on-badge: #121519;
}
.cn-handoff-marker {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 0;
  z-index: auto;
  pointer-events: none;
}
.cn-handoff-marker.is-kind-safe {
  --handoff-color: var(--handoff-safe);
  color: var(--handoff-safe);
}
.cn-handoff-marker.is-kind-effectSafe {
  --handoff-color: var(--handoff-effect-safe);
  color: var(--handoff-effect-safe);
}
.cn-handoff-marker.is-kind-cooldownReady {
  --handoff-color: var(--handoff-cooldown);
  color: var(--handoff-cooldown);
}
.cn-handoff-marker.is-kind-switchHandoff {
  --handoff-color: var(--handoff-switch);
  color: var(--handoff-switch);
}
.cn-handoff-marker.is-kind-earliest {
  --handoff-color: var(--handoff-earliest);
  color: var(--handoff-earliest);
}
.cn-handoff-marker.is-kind-sustained {
  --handoff-color: var(--handoff-sustained);
  color: var(--handoff-sustained);
}
.cn-handoff-stem {
  position: absolute;
  top: 12px;
  bottom: 14px;
  left: 0;
  z-index: 1;
  width: 0;
  transform: translateX(-0.75px);
}
.cn-handoff-marker.is-kind-safe .cn-handoff-stem {
  z-index: 2;
  border-left: 1.5px solid currentColor;
}
.cn-handoff-marker.is-kind-effectSafe .cn-handoff-stem {
  z-index: 2;
  border-left: 1.5px solid currentColor;
}
.cn-handoff-marker.is-kind-cooldownReady .cn-handoff-stem {
  z-index: 2;
  border-left: 1.5px dashed currentColor;
}
.cn-handoff-marker.is-kind-switchHandoff .cn-handoff-stem {
  z-index: 2;
  border-left: 1.5px solid currentColor;
}
.cn-handoff-marker.is-kind-earliest .cn-handoff-stem {
  border-left: 1.5px dashed currentColor;
}
.cn-handoff-marker.is-kind-sustained .cn-handoff-stem {
  border-left: 1.5px dotted currentColor;
}
.cn-handoff-marker.is-snapped .cn-handoff-stem {
  border-left-width: 2px;
}
.cn-handoff-glyph {
  position: absolute;
  top: 3px;
  left: 0;
  z-index: 5;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 11px;
  height: 11px;
  transform: translateX(-50%);
}
.cn-handoff-marker.is-kind-safe .cn-handoff-glyph {
  z-index: 6;
}
.cn-handoff-marker.is-kind-effectSafe .cn-handoff-glyph {
  z-index: 6;
}
.cn-handoff-glyph.is-multi-glyph {
  padding: 0 2px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--surface, #f7f4ec) 88%, transparent);
}
.cn-handoff-glyph-icon.is-glyph-safe {
  color: var(--handoff-safe);
}
.cn-handoff-glyph-icon.is-glyph-effectSafe {
  color: var(--handoff-effect-safe);
}
.cn-handoff-glyph-icon.is-glyph-cooldownReady {
  color: var(--handoff-cooldown);
}
.cn-handoff-glyph-icon.is-glyph-switchHandoff {
  color: var(--handoff-switch);
}
.cn-handoff-glyph-icon.is-glyph-earliest {
  color: var(--handoff-earliest);
}
.cn-handoff-glyph-icon.is-glyph-sustained {
  color: var(--handoff-sustained);
}
.cn-handoff-marker.is-near-left .cn-handoff-glyph {
  left: 1px;
  transform: translateX(0);
}
.cn-handoff-marker.is-snapped .cn-handoff-glyph {
  transform: translateX(-50%) scale(1.22);
  filter: drop-shadow(0 0 3px currentColor);
}
.cn-handoff-marker.is-near-left.is-snapped .cn-handoff-glyph {
  transform: translateX(0) scale(1.22);
}
.cn-handoff-tag {
  position: absolute;
  top: 1px;
  left: 8px;
  z-index: 12;
  padding: 0 4px;
  border: 1px solid color-mix(in srgb, currentColor 65%, transparent);
  border-radius: 3px;
  background: var(--surface, #f7f4ec);
  color: currentColor;
  font: 700 9px/12px var(--f-sans, sans-serif);
  white-space: nowrap;
  box-shadow: 0 1px 3px rgba(26, 24, 21, 0.14);
}
.cn-handoff-marker.is-near-right .cn-handoff-tag {
  left: auto;
  right: 7px;
}
.cn-handoff-marker.is-snapped .cn-handoff-tag {
  border-color: var(--handoff-color);
  background: var(--handoff-color);
  color: var(--handoff-on-badge);
}
.cn-handoff-marker.is-unverified {
  opacity: 0.64;
}
.cn-handoff-marker.is-unverified .cn-handoff-tag {
  border-style: dashed;
}
.cn-action-drag-origin {
  position: absolute;
  z-index: 5;
  min-width: 2px;
  box-sizing: border-box;
  border: 1.5px dashed var(--body, #4a4640);
  border-radius: 3px;
  background: color-mix(in srgb, var(--panel, #efeae0) 22%, transparent);
  opacity: 1;
  pointer-events: none;
}
.cn-action-drag-ghost {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 9999;
  pointer-events: none;
  will-change: transform;
  min-width: 184px;
  max-width: 268px;
  padding: 6px 9px;
  border: 1px solid var(--line-strong, #c9c1b2);
  border-left: 3px solid var(--ghost-accent, var(--mark, #c23b3d));
  border-radius: var(--r-card, 5px);
  background: var(--surface, #fbf8f1);
  color: var(--ink, #1f1d1a);
  font-family: var(--f-sans, sans-serif);
  box-shadow: 0 8px 22px rgba(26, 24, 21, 0.18);
}
.cn-action-drag-ghost[data-theme='dark'] {
  border-color: var(--line-strong, rgba(226, 220, 210, 0.24));
  background: var(--surface, #1f2229);
  color: var(--ink, #f2ede3);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
}
.cn-action-drag-ghost.is-snap-safe {
  border-left-color: #0f766e;
}
.cn-action-drag-ghost[data-theme='dark'].is-snap-safe {
  border-left-color: #2dd4bf;
}
.cn-action-drag-ghost.is-snap-effectSafe {
  border-left-color: #1d4ed8;
}
.cn-action-drag-ghost[data-theme='dark'].is-snap-effectSafe {
  border-left-color: #60a5fa;
}
.cn-action-drag-ghost.is-state-blocked {
  border-left-color: var(--mark, #c23b3d);
}
.cn-action-drag-ghost.is-state-unverified {
  border-left-color: var(--warn, #7c560f);
}
.cn-action-drag-ghost.is-snap-earliest {
  border-left-color: #c2410c;
}
.cn-action-drag-ghost[data-theme='dark'].is-snap-earliest {
  border-left-color: #fb923c;
}
.cn-action-drag-ghost.is-snap-sustained {
  border-left-color: #854d0e;
}
.cn-action-drag-ghost[data-theme='dark'].is-snap-sustained {
  border-left-color: #facc15;
}
.cn-action-drag-ghost-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
}
.cn-action-drag-ghost-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 700;
}
.cn-action-drag-ghost-time {
  flex: 0 0 auto;
  font-family: var(--f-mono, monospace);
  font-size: 10px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--mark, #c23b3d);
}
.cn-action-drag-ghost-sub {
  margin-top: 2px;
  font-size: 10px;
  line-height: 1.3;
}
.cn-action-drag-ghost-snap {
  font-weight: 700;
  color: var(--ink, #1f1d1a);
}
.cn-action-drag-ghost[data-theme='dark'] .cn-action-drag-ghost-snap {
  color: var(--ink, #f2ede3);
}
.cn-action-drag-ghost.is-out-of-bounds {
  border-left-color: var(--mark, #c23b3d);
  opacity: 0.88;
}
.cn-action-drag-ghost-oob {
  font-weight: 700;
  color: var(--mark, #c23b3d);
}
.cn-action-drag-ghost-hint {
  color: var(--muted, #6e675d);
}
.compact-planning .cn-library-instant-ghost {
  position: absolute;
  z-index: 8;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  box-sizing: border-box;
  min-width: 24px;
  padding: 0 6px;
  border: 1.5px dashed color-mix(in srgb, var(--lane-accent, var(--mark)) 78%, transparent);
  border-radius: 3px;
  background: color-mix(in srgb, var(--lane-accent, var(--mark)) 16%, var(--surface));
  color: var(--ink);
  pointer-events: none;
  overflow: hidden;
  box-shadow: 0 2px 6px rgba(26, 24, 21, 0.08);
}
.compact-planning .cn-library-instant-ghost.is-switch {
  border-color: var(--warn);
  background: color-mix(in srgb, var(--warn) 22%, var(--surface));
}
.compact-planning .cn-instant-ghost-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  font-weight: 700;
}
.compact-planning .cn-instant-ghost-dur {
  flex: 0 0 auto;
  font-family: var(--f-mono);
  font-size: 10px;
  color: var(--body);
  font-variant-numeric: tabular-nums;
}
.compact-planning .lane-row[data-lane-kind='actor-kibo'] {
  background: repeating-linear-gradient(90deg, var(--line) 0 1px, transparent 1px var(--timeline-grid-step)), color-mix(in srgb, var(--panel) 45%, var(--surface));
}
.compact-planning .cn-review-hit.cn-hit-diamond {
  width: 6px;
  height: 6px;
  min-width: 6px;
  min-height: 6px;
  box-sizing: content-box;
  padding: 0;
  border-radius: 1px;
  border: 1px solid var(--surface);
  background: var(--lane-accent, var(--slot-a));
  box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ink) 20%, transparent);
  transform: translate(-50%, 0) rotate(45deg);
  transition: top 160ms ease-out, transform 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
  cursor: pointer;
  z-index: 5;
}
.compact-planning .cn-review-hit.cn-hit-diamond.is-kibo {
  width: 6px;
  height: 6px;
  min-width: 6px;
  min-height: 6px;
  background: var(--lane-accent, var(--kibo-1));
}
.compact-planning .cn-review-hit.cn-hit-diamond.is-coop {
  background: #9b2c68;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .cn-review-hit.cn-hit-diamond.is-coop) {
  background: #d966a5;
}
.compact-planning .cn-review-hit.cn-hit-diamond::before {
  display: none;
}
.compact-planning .cn-review-hit.cn-hit-diamond:hover {
  transform: translate(-50%, 0) rotate(45deg) scale(1.25);
  z-index: 7;
}
.compact-planning .cn-review-hit.cn-hit-diamond.selected {
  background: var(--mark);
  border-color: var(--surface);
  transform: translate(-50%, 0) rotate(45deg) scale(1.32);
  box-shadow: 0 0 0 1.5px var(--mark);
  outline: none;
  z-index: 8;
}
.compact-planning .cn-review-interaction:focus-visible {
  outline: 2px solid var(--mark);
  outline-offset: 1px;
}
.compact-planning .action-block,
.compact-planning .action-block.cn-source-action {
  z-index: 3;
  border: 1px solid color-mix(in srgb, var(--lane-accent, var(--slot-a)) 58%, transparent);
  border-radius: 3px;
  background: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 16%, var(--surface));
  color: var(--ink);
  font-weight: 600;
  box-shadow: none;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block),
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.cn-source-action) {
  border-color: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 64%, transparent);
  background: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 24%, var(--surface));
}
.compact-planning .action-block.is-cn-min-width {
  border-color: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 74%, transparent);
  background: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 22%, var(--surface));
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.is-cn-min-width) {
  border-color: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 78%, transparent);
  background: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 30%, var(--surface));
}
.compact-planning .action-block.is-cn-end-clamped {
  border-right-width: 2px;
  border-right-color: var(--lane-accent, var(--slot-a));
  border-radius: 3px 2px 2px 3px;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.is-cn-end-clamped) {
  border-right-color: var(--lane-accent, var(--slot-a));
}
.compact-planning .action-block:hover,
.compact-planning .action-block:focus {
  z-index: 4;
  border-color: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 84%, transparent);
  background: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 23%, var(--surface));
  outline: none;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block:hover),
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block:focus) {
  background: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 32%, var(--surface));
}
.compact-planning .action-block .action-block-copy {
  color: var(--ink);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  white-space: nowrap;
  overflow: hidden;
  padding: 0 1px;
}
.compact-planning .action-block.has-cn-damage-warning .action-block-copy {
  padding: 0 6px 0 1px;
  gap: 1px;
}
.compact-planning .action-block.has-cn-damage-warning .cn-action-form-badge {
  min-width: 11px;
  padding: 0 1px;
  font-size: 8.5px;
}
.compact-planning .action-block.has-cn-damage-warning .action-block-copy strong {
  flex: 0 0 auto;
  font-size: 10.5px;
}
.compact-planning .action-block .action-block-copy strong {
  white-space: nowrap;
  overflow: hidden;
  line-height: 1.1;
}
.cn-action-form-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  height: 14px;
  min-width: 14px;
  padding: 0 2px;
  border-radius: 2px;
  font-size: 9px;
  line-height: 1;
  font-weight: 700;
  letter-spacing: -0.02em;
  pointer-events: none;
  box-sizing: border-box;
}
.cn-action-form-badge.is-outlined {
  border: 1px solid var(--cn-special);
  background: var(--cn-special-soft);
  color: var(--cn-special);
}
.cn-action-form-badge.is-solid {
  border: 1px solid var(--cn-special);
  background: var(--cn-special);
  color: var(--cn-on-special);
}
.cn-action-form-topmark {
  position: absolute;
  top: 1px;
  left: 1px;
  right: 1px;
  height: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1px;
  pointer-events: none;
  box-sizing: border-box;
}
.cn-action-form-topmark.is-beside-warning {
  right: 10px;
}
.cn-action-form-topmark.is-below-warning {
  top: 14px;
  left: 0.5px;
  right: 0.5px;
}
.cn-density-compact .cn-action-form-topmark.is-below-warning {
  top: 13px;
}
.cn-action-form-topmark.is-ultra-narrow {
  left: 0.5px;
  right: 0.5px;
  gap: 0.5px;
}
.cn-action-form-topmark.is-dot {
  justify-content: flex-start;
}
.cn-action-form-topmark.is-bar {
  justify-content: flex-end;
}
.cn-action-form-topmark.is-dot-bar {
  justify-content: space-between;
}
.cn-action-form-topmark.is-ultra-narrow.is-dot,
.cn-action-form-topmark.is-ultra-narrow.is-bar,
.cn-action-form-topmark.is-ultra-narrow.is-dot-bar {
  justify-content: center;
}
.cn-form-top-dot {
  flex: 0 0 auto;
  width: 3px;
  height: 3px;
  max-width: 100%;
  border-radius: 50%;
  background: var(--cn-special);
}
.cn-form-top-bar {
  flex: 0 0 auto;
  width: 4px;
  height: 2px;
  max-width: 100%;
  border-radius: 1px;
  background: var(--cn-special);
}
.cn-form-top-tick {
  flex: 0 0 auto;
  width: 2px;
  height: 3px;
  max-width: 100%;
  border-radius: 0.5px;
  background: var(--cn-special);
}
.cn-action-form-topmark.is-ultra-narrow .cn-form-top-dot {
  width: 2.5px;
  height: 2.5px;
}
.cn-action-form-topmark.is-ultra-narrow .cn-form-top-bar {
  width: min(3.5px, 100%);
  height: 2px;
}
.cn-action-form-topmark.is-ultra-narrow .cn-form-top-tick {
  width: 1.5px;
  height: 2.5px;
}
.cn-action-drag-ghost-title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.compact-planning .action-block small {
  color: var(--body);
}
.compact-planning .action-block .action-kind-icon {
  color: var(--lane-accent, var(--focus));
}
.compact-planning .action-block .action-image-icon {
  background: var(--panel);
}
.compact-planning .action-block.cn-ultimate-action {
  border-inline-start: 2.5px solid var(--lane-accent, var(--slot-a));
  background: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 22%, var(--surface));
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.cn-ultimate-action) {
  background: color-mix(in srgb, var(--lane-accent, var(--slot-a)) 31%, var(--surface));
}
.compact-planning .action-block.type-kiboEvent {
  border: 1px solid color-mix(in srgb, var(--lane-accent, var(--kibo-1)) 60%, transparent);
  background: color-mix(in srgb, var(--lane-accent, var(--kibo-1)) 16%, var(--surface));
  color: var(--ink);
  box-shadow: none;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.type-kiboEvent) {
  background: color-mix(in srgb, var(--lane-accent, var(--kibo-1)) 24%, var(--surface));
}
.compact-planning .action-block.type-resource {
  border-color: color-mix(in srgb, var(--focus) 55%, transparent);
  background: color-mix(in srgb, var(--focus) 14%, var(--surface));
  color: var(--ink);
}
.compact-planning .action-block.type-enemyEvent,
.compact-planning .action-block.type-annotation,
.compact-planning .action-block.type-wait {
  border-color: color-mix(in srgb, var(--warn) 55%, transparent);
  background: color-mix(in srgb, var(--warn) 14%, var(--surface));
  color: var(--ink);
}
.compact-planning .action-block.derived-readonly,
.compact-planning .action-block[data-source-triggered-fragment='true'] {
  border: 1px dashed color-mix(in srgb, var(--lane-accent, var(--kibo-1)) 52%, transparent);
  background: color-mix(in srgb, var(--lane-accent, var(--kibo-1)) 10%, var(--surface));
  color: var(--body);
  box-shadow: none;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.derived-readonly),
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block[data-source-triggered-fragment='true']) {
  background: color-mix(in srgb, var(--lane-accent, var(--kibo-1)) 17%, var(--surface));
}
.compact-planning .action-block.derived-readonly .action-block-copy,
.compact-planning .action-block[data-source-triggered-fragment='true'] .action-block-copy {
  color: var(--body);
}
.compact-planning .action-block.cn-unnamed-skill {
  border: 1px dashed var(--line-strong);
  background:
    repeating-linear-gradient(
      135deg,
      color-mix(in srgb, var(--ink) 8%, transparent) 0 4px,
      transparent 4px 9px
    ),
    var(--panel);
  color: var(--ink);
  box-shadow: none;
}
.compact-planning .action-block.cn-unnamed-skill .action-block-copy {
  color: var(--ink);
}
.compact-planning .action-block.is-cn-crowded-left {
  box-shadow: -1px 0 0 0 var(--surface);
}
.compact-planning .action-block.cursor-active {
  border-color: var(--lane-accent, var(--focus));
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--lane-accent, var(--focus)) 28%, transparent);
}
.compact-planning .action-block.batch-selected {
  border-color: var(--focus);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 24%, transparent);
}
.compact-planning .action-block.edit-focused {
  border-color: var(--warn);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--warn) 28%, transparent);
}
.compact-planning .action-block.auto-delayed,
.compact-planning .action-block.readiness-unresolved {
  border-color: var(--warn);
  background: color-mix(in srgb, var(--warn) 16%, var(--surface));
  color: var(--ink);
}
.compact-planning .action-block.overlap,
.compact-planning .action-block.readiness-blocked {
  border-color: var(--mark);
  background: color-mix(in srgb, var(--mark) 16%, var(--surface));
  color: var(--ink);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--mark) 24%, transparent);
}
.compact-planning .action-block.cn-damage-interrupted {
  box-shadow: inset 0 0 0 1px var(--mark);
}
.compact-planning .action-block.cn-damage-interrupted.is-cn-ultra-narrow {
  border-left-width: 0;
  border-right-width: 0;
  background: var(--surface);
  box-shadow: inset 0 1px 0 var(--mark), inset 0 -1px 0 var(--mark);
}
.compact-planning .cn-damage-warning {
  color: var(--mark-deep);
}
.compact-planning .action-block.cn-damage-interrupted.is-cn-ultra-narrow .cn-damage-warning {
  left: 0;
  right: 0;
  top: 0;
  text-align: center;
  font-weight: 800;
  color: #7d1619;
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.cn-damage-interrupted.is-cn-ultra-narrow .cn-damage-warning) {
  color: #ff9f98;
}
.compact-planning .action-block.selected,
.compact-planning .action-block.multi-selected,
.compact-planning .action-block.derived-readonly.selected {
  z-index: 4;
  border: 1.5px solid var(--mark);
  background: color-mix(in srgb, var(--mark) 14%, var(--surface));
  color: var(--ink);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--mark) 32%, transparent);
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.selected),
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.multi-selected),
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.derived-readonly.selected) {
  border-color: var(--mark);
  background: color-mix(in srgb, var(--mark) 22%, var(--surface));
}
.compact-planning .action-block.selected .action-block-copy,
.compact-planning .action-block.multi-selected .action-block-copy {
  color: var(--ink);
}
.compact-planning .cn-live-drag .cn-preview-changed {
  box-shadow: 0 0 0 1px var(--focus);
}
.compact-planning .cn-live-drag .cn-preview-conflict,
.compact-planning .action-block.cn-preview-conflict {
  border-color: var(--mark);
  box-shadow: 0 0 0 1px var(--mark);
}
.compact-planning .action-block.cn-diag-rejected {
  border: 1.5px solid #b42318;
  background: color-mix(in srgb, #b42318 14%, var(--surface));
  color: var(--ink);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, #b42318 32%, transparent);
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.cn-diag-rejected) {
  border-color: #f87171;
  background: color-mix(in srgb, #ef4444 22%, var(--surface));
  color: var(--ink);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, #f87171 42%, transparent);
}
.compact-planning .action-block.cn-diag-uncertain {
  border: 1.5px dashed #b45309;
  background: color-mix(in srgb, #d97706 14%, var(--surface));
  color: var(--ink);
}
:global([data-theme='dark'] .timeline-panel.compact-planning .action-block.cn-diag-uncertain) {
  border-color: #fbbf24;
  background: color-mix(in srgb, #f59e0b 20%, var(--surface));
  color: var(--ink);
}
.compact-planning .action-block.has-cn-diagnostic-badge .action-block-copy {
  padding: 0 17px 0 3px;
}
.compact-planning .action-block.has-cn-diagnostic-badge.is-cn-ultra-narrow .action-block-copy {
  padding: 0;
}
.cn-diagnostic-badge {
  position: absolute;
  top: 2px;
  right: 2px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 13px;
  height: 13px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 800;
  line-height: 1;
  pointer-events: none;
}
.cn-diagnostic-badge.is-rejected {
  background: #b42318;
  color: #ffffff;
}
:global([data-theme='dark'] .timeline-panel .cn-diagnostic-badge.is-rejected) {
  background: #f87171;
  color: #1c1010;
}
.cn-diagnostic-badge.is-uncertain {
  background: #92400e;
  color: #ffffff;
}
:global([data-theme='dark'] .timeline-panel .cn-diagnostic-badge.is-uncertain) {
  background: #fbbf24;
  color: #1f1608;
}
.compact-planning .action-block .overlap-badge {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
}
.compact-planning .action-block .auto-delay-badge {
  border-color: var(--warn);
  background: var(--warn-soft);
  color: var(--warn);
}
.compact-planning .timeline-action-result-edit-button {
  border-color: var(--line-strong);
  background: var(--surface);
  color: var(--ink);
}
.compact-planning .timeline-action-result-edit-button:hover,
.compact-planning .timeline-action-result-edit-button:focus {
  border-color: var(--focus);
  background: var(--focus-soft);
}
.compact-planning .duration-handle {
  border-left-color: var(--line-strong);
  background: linear-gradient(90deg, transparent 0 3px, var(--muted) 3px 4px, transparent 4px 7px);
}
.compact-planning .action-placement-ghost {
  border-color: var(--focus);
  background: color-mix(in srgb, var(--focus) 16%, var(--surface));
  color: var(--ink);
  box-shadow: 0 4px 12px rgba(42, 40, 37, 0.14);
}
.compact-planning .action-placement-ghost.status-adjustable {
  border-color: var(--warn);
  background: var(--warn-soft);
  color: var(--ink);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--warn) 28%, transparent);
}
.compact-planning .action-placement-ghost.status-blocked {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--mark) 28%, transparent);
}
.compact-planning .action-placement-ghost.status-unresolved {
  border-color: var(--line-strong);
  background: var(--panel);
  color: var(--body);
}
.compact-planning .action-placement-guide {
  color: var(--focus);
}
.compact-planning .action-placement-guide.status-adjustable {
  color: var(--warn);
}
.compact-planning .action-placement-guide.status-blocked {
  color: var(--mark);
}
.compact-planning .action-placement-guide.status-unresolved {
  color: var(--muted);
}
.compact-planning .action-placement-guide span {
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: currentColor;
}
.compact-planning .timeline-frame-cursor {
  z-index: auto;
  transform: none;
  margin-left: -0.5px;
  background: transparent;
  box-shadow: none;
}
.compact-planning .timeline-frame-cursor-stem {
  position: absolute;
  inset: 0;
  z-index: 2;
  background: var(--mark);
  pointer-events: none;
}
.compact-planning .timeline-frame-cursor-handle {
  z-index: 11;
  border-color: var(--mark);
  background: var(--mark);
}
.compact-planning .box-selection-overlay {
  border-color: var(--focus);
  background: color-mix(in srgb, var(--focus) 14%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--focus) 18%, transparent);
  pointer-events: none;
}
.compact-planning .cycle-section-highlight {
  border-inline-color: color-mix(in srgb, var(--focus) 40%, transparent);
  background: color-mix(in srgb, var(--focus) 8%, transparent);
}
.compact-planning .cycle-boundary {
  border-left-color: var(--warn);
  color: var(--warn);
}
.compact-planning .cycle-boundary span {
  border-color: var(--warn);
  background: var(--warn-soft);
  color: var(--ink);
}
.compact-planning .cycle-boundary.selected {
  border-left-color: var(--focus);
  filter: none;
}
.compact-planning .cycle-boundary.selected span {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--ink);
}
.compact-planning .cn-switch-marker {
  border-left-color: var(--warn);
}
.compact-planning .timeline-entry-palette[open] summary {
  border-color: var(--focus);
  background: var(--focus-soft);
}
.compact-planning .timeline-entry-palette-menu {
  border-color: var(--line-strong);
  background: var(--surface);
  box-shadow: 0 8px 24px rgba(42, 40, 37, 0.14);
}
.compact-planning .timeline-entry-palette-menu button {
  border-color: var(--line);
  background: var(--panel);
  color: var(--ink);
}
.compact-planning .timeline-entry-palette-menu button:hover,
.compact-planning .timeline-entry-palette-menu button:focus-visible {
  border-color: var(--focus);
  background: var(--focus-soft);
}
.compact-planning .empty-lane {
  border-color: var(--line-strong);
  color: var(--muted);
}
.compact-planning select option {
  background: var(--surface);
  color: var(--ink);
}
.compact-planning .lane-label.cn-drop-eligible,
.compact-planning .lane-row.cn-drop-eligible { outline: 1px dashed color-mix(in srgb, var(--lane-accent, var(--line-strong)) 55%, transparent); outline-offset: -2px; }
.compact-planning .lane-row.cn-drop-eligible.drop-target { outline-style: solid; background-color: color-mix(in srgb, var(--lane-accent, var(--mark)) 7%, transparent); }
.compact-planning .lane-row.cn-drop-rejected { outline: 1px dashed var(--mark); outline-offset: -2px; cursor: no-drop; }
.cn-drop-time {
  position: absolute; inset-block: 0; z-index: 7; border-inline-start: 2px solid var(--mark);
  pointer-events: none;
}
.cn-drop-time span {
  display: block; margin: 2px; padding: 1px 4px; border-radius: var(--r-btn); background: var(--mark);
  color: #ffffff; font: 600 11px/16px var(--f-mono); white-space: nowrap;
}
.cn-drop-time.label-before span { transform: translateX(calc(-100% - 6px)); }
.cn-conflict-marker {
  position: absolute; z-index: 6; display: flex; align-items: flex-end; justify-content: flex-start;
  min-width: 24px; height: 20px; padding: 0 1px 2px; border: 0; background: transparent; cursor: pointer;
}
.cn-conflict-marker span {
  min-width: 15px; padding: 0 2px; border-radius: 3px 3px 3px 0; background: var(--warn-soft); color: var(--warn);
  border: 1px solid var(--warn);
  font: 700 12px/15px var(--f-mono);
}
.cn-conflict-marker.marker-before { transform: translateX(-100%); justify-content: flex-end; }
.cn-conflict-marker[aria-pressed='true'] span, .cn-conflict-marker:focus-visible span { outline: var(--focus-ring); }
.compact-planning .action-block,
.compact-planning .timeline-frame-cursor-handle,
.compact-planning :deep(.switch-event-marker) { touch-action: none; }
.compact-planning .controlled-actor-interval { border-top-width: 1px; background: color-mix(in srgb, var(--controlled-actor-accent) 7%, transparent); }
.compact-planning .cn-drag-feedback[data-status='idle'] { display: none; }
.compact-planning .cn-drag-feedback {
  position: absolute;
  z-index: 12;
  inset-inline-end: 12px;
  inset-block-end: 26px;
  width: min(390px, calc(100% - 24px));
  height: auto;
  min-height: 30px;
  pointer-events: none;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 4px 12px rgba(26, 24, 21, 0.1);
}
.compact-planning .cn-drag-feedback.blocked, .compact-planning .cn-drag-feedback.wrong-lane { border-color: var(--mark); background: var(--mark-soft); color: var(--mark-deep); }
.compact-planning .cn-drag-feedback.pending-warning { border-color: var(--warn); background: var(--warn-soft); color: var(--warn); }
@media (max-width: 1279px) {
  .compact-planning .timeline-tools { flex-wrap: wrap; }
}
@media (max-width: 1180px) {
  .compact-planning .controlled-actor-readout { display: none; }
}
@media (max-width: 767px) {
  .timeline-panel.compact-planning { --timeline-label-width: 108px; }
  .compact-planning .panel-title {
    flex: 0 0 auto;
    height: auto;
    min-height: 34px;
    flex-wrap: wrap;
    align-items: center;
    padding: 4px 6px;
  }
  .compact-planning .panel-title > h2, .compact-planning .panel-title > .panel-icon { display: none; }
  .compact-planning .timeline-tools {
    width: 100%;
    flex-wrap: wrap;
    justify-content: flex-start;
    margin-left: 0;
    padding-bottom: 0;
    gap: 4px 5px;
    overflow: visible;
  }
  .compact-planning .zoom-slider { flex: 0 1 68px; width: 64px; min-width: 52px; }
  .compact-planning .timeline-cursor-readout { min-width: 0; padding-inline: 2px; font-size: 10px; }
  .compact-planning .timeline-duration-control > span,
  .compact-planning .cn-duration-pill .cn-pill-prefix { display: none; }
  .compact-planning .timeline-duration-control select { padding-inline: 3px; }
  .compact-planning .cn-toolbar-pill { padding: 0 6px; }
  .compact-planning .lane-label[data-lane-kind='actor-action'] { gap: 0; padding: 0; }
  .compact-planning .lane-label[data-lane-kind='actor-action'] .lane-avatar { width: 24px; height: 24px; flex-basis: 24px; }
  .compact-planning .lane-label[data-lane-kind='actor-action'] :deep(.lane-micro-bar) { flex-wrap: wrap; }
  .compact-planning .lane-label[data-lane-kind='actor-action'] :deep(.lane-micro-actions) { margin-inline-start: auto; }
  .compact-planning .lane-label[data-lane-kind='actor-action'] :deep(.lane-lv-chip) { display: none; }
  .compact-planning .lane-label[data-lane-kind='actor-action'] :deep(.lane-quick-slots) { display: none; }
  .compact-planning .lane-label.kibo { padding-left: 4px; }
  .compact-planning .lane-identity-copy strong { font-size: 11px; }
}

.cn-hit-candidate-popover {
  position: fixed;
  z-index: 3500;
  box-sizing: border-box;
  border: 1px solid var(--line-field);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 10px 28px rgba(42, 40, 37, 0.18);
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
}

:global([data-theme='dark'] .cn-hit-candidate-popover) {
  box-shadow: 0 10px 28px rgba(9, 8, 7, 0.5);
}

.cn-hit-cand-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 4px 8px 4px 10px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
  font-size: 12px;
}

.cn-hit-cand-head strong {
  flex: 1 1 auto;
  color: var(--ink);
  font-weight: 600;
}

.cn-hit-cand-total {
  color: var(--body);
  font-size: 11.5px;
  font-weight: 600;
}

.cn-hit-cand-close {
  width: 24px;
  height: 24px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--muted);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.cn-hit-cand-close:hover {
  background: var(--surface);
  color: var(--ink);
}

.cn-hit-cand-list {
  list-style: none;
  margin: 0;
  padding: 4px;
  max-height: 264px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cn-hit-cand-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 32px;
  align-items: center;
  gap: 4px;
}

.cn-hit-cand-btn {
  min-height: 40px;
  padding: 5px 8px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--ink);
  display: grid;
  grid-template-columns: minmax(58px, auto) minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
  text-align: left;
  font-family: var(--f-sans);
  cursor: pointer;
}

.cn-hit-cand-btn.is-closest {
  background: var(--focus-soft);
  border-color: color-mix(in srgb, var(--focus) 32%, transparent);
}

.cn-hit-cand-btn:hover {
  background: var(--panel);
}

.cn-hit-cand-btn.is-closest:hover {
  background: color-mix(in srgb, var(--focus-soft) 80%, var(--panel));
}

.cn-hit-cand-btn:focus-visible,
.cn-hit-cand-graph-btn:focus-visible,
.cn-hit-cand-close:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.cn-hit-cand-time-col {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  line-height: 1.25;
}

.cn-hit-cand-time {
  font-size: 12px;
  color: var(--body);
}

.cn-hit-cand-ord {
  font-size: 10.5px;
  color: var(--muted);
  font-weight: 600;
  white-space: nowrap;
}

.cn-hit-cand-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.cn-hit-cand-title-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.cn-hit-cand-copy strong {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cn-hit-cand-closest-badge {
  flex: 0 0 auto;
  padding: 0 5px;
  height: 16px;
  line-height: 16px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--slot-a) 10%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--slot-a) 34%, transparent);
  color: var(--slot-a);
  font-size: 10px;
  font-weight: 600;
}

.cn-hit-cand-copy small {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cn-hit-cand-dmg {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--mark-deep);
}

.cn-hit-cand-graph-btn {
  width: 32px;
  height: 32px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--body);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.cn-hit-cand-graph-btn:hover {
  background: var(--panel);
  border-color: var(--line-field);
  color: var(--ink);
}
:deep(.is-cn-locate-flash) {
  outline: 2px solid var(--mark);
  outline-offset: 2px;
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--mark) 24%, transparent);
  z-index: 12;
}
</style>
