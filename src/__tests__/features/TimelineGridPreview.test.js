import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import TimelineGridPreview from '../../features/workbench/TimelineGridPreview.vue';
import TimelineOperationAxis from '../../features/workbench/TimelineOperationAxis.vue';
import { serializeWorkbenchTimelineEntry } from '../../domain/workbenchTimelineEntry';
import { projectVerifiedTuningMarkCurves } from '../../simulation/projection/projectVerifiedTuningMarkCurves';

function readStyleNumber(style, property) {
  return Number(
    String(style).match(new RegExp(`${property}:\\s*([\\d.]+)`, 'u'))?.[1]
  );
}

describe('TimelineGridPreview', () => {
  it('consumes native horizontal wheels at the axis boundary without stealing ordinary vertical scrolling',()=>{
    const wrapper=mount(TimelineGridPreview,{props:createTimelineProps({planningMode:true})});
    const viewport=wrapper.get('[data-testid="workbench-timeline-viewport"]').element,scale=wrapper.get('[data-testid="workbench-timeline-scale-viewport"]').element;
    for(const deltaX of [-320,180]){
      const event=new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaX,deltaY:0});viewport.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);expect(scale.scrollLeft).toBe(viewport.scrollLeft);
    }
    const before=viewport.scrollLeft,vertical=new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:120});viewport.dispatchEvent(vertical);
    expect(vertical.defaultPrevented).toBe(false);expect(viewport.scrollLeft).toBe(before);expect(wrapper.emitted('move-selected-actions')).toBeUndefined();wrapper.unmount();
  });
  it('cancels a held gesture when changing scenarios even if both use identical action ids and positions',async()=>{
    const wrapper=mount(TimelineGridPreview,{attachTo:document.body,props:createTimelineProps({planningMode:true,planningContextKey:'one'})});
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect=()=>createRect(0,0,600,240);
    const action=wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-a"]');
    action.element.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,button:0,clientX:20}));
    window.dispatchEvent(new MouseEvent('pointermove',{clientX:60}));await wrapper.setProps({planningContextKey:'two'});
    window.dispatchEvent(new MouseEvent('pointerup',{clientX:100}));await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();expect(wrapper.emitted('clear-action-placement-preview')).toHaveLength(1);wrapper.unmount();
  });
  it('renders live whole-lane durations without applying pointer displacement twice and cancels on blur',async()=>{
    const props=createTimelineProps({planningMode:true,snapMs:20});
    props.actions = props.actions.map(action => ({ ...action, actionKind: 'star-skill' }));
    const wrapper=mount(TimelineGridPreview,{attachTo:document.body,props});
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect=()=>createRect(0,0,600,240);
    const action=wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-a"]');
    action.element.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,button:0,clientX:20}));
    window.dispatchEvent(new MouseEvent('pointermove',{clientX:60}));await nextTick();
    const starts=Number(action.attributes('data-start-ms'));
    const key = wrapper.get('[data-testid="workbench-timeline-operation-marker"][data-input-action-id="action-a"]');
    expect(Number(key.attributes('data-start-ms'))).toBe(starts);
    await wrapper.setProps({planningPreview:{active:true,status:'ready',kind:'move',actionIds:['action-a'],actions:props.actions.map(a=>({...a,
      startMs:a.startMs+200,durationMs:a.id==='action-a'?200:900,timing:{status:'computed'}}))}});
    expect(Number(action.attributes('data-start-ms'))).toBe(starts);
    expect(Number(key.attributes('data-start-ms'))).toBe(starts);
    expect(action.attributes('data-duration-ms')).toBe('200');
    expect(wrapper.get('[data-action-id="action-b"][data-testid="workbench-timeline-action"]').attributes('data-duration-ms')).toBe('900');
    await wrapper.setProps({planningPreview:{...wrapper.props('planningPreview'),status:'blocked',error:'窗口尚未开放'}});
    expect(wrapper.get('[data-testid="cn-drag-feedback"]').text()).toContain('窗口尚未开放');
    expect(action.attributes('data-preview-conflict')).toBe('true');
    window.dispatchEvent(new Event('blur'));await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();expect(wrapper.emitted('clear-action-placement-preview')).toHaveLength(1);
    wrapper.unmount();
  });
  it('shows the planning operation axis by default, updates switch keys by team slot and toggles the layer', async () => {
    const actors = [
      { id: 'actor-a', characterId: 101010, name: '小玉' },
      { id: 'actor-b', characterId: 109002, name: '夏儿' },
    ];
    const first = { slotId: 'slot-a', characterId: 101010 };
    const empty = { slotId: 'slot-b', characterId: null };
    const third = { slotId: 'slot-c', characterId: 109002 };
    const actions = [
      { id: 'skill', type: 'skill', actionKind: 'ultimate', name: '星决技', actorId: 'actor-a', startMs: 0, durationMs: 200 },
      { id: 'switch', type: 'switch', name: '切人', actorId: 'actor-a', targetCharacterId: 109002, startMs: 1000, durationMs: 0 },
      { id: 'auto-pet', type: 'kiboEvent', actionKind: 'pet-command', name: '自动奇波', actorId: 'actor-a', slot: 206,
        sourceTriggeredFragment: true, startMs: 1200, durationMs: 100 },
    ];
    const wrapper = mount(TimelineGridPreview, { props: createTimelineProps({
      planningMode: true, compactPlanning: true, actors, actions, timelineTopology: { teamSlots: [first, empty, third] },
    }) });
    const markers = () => wrapper.findAll('[data-testid="workbench-timeline-operation-marker"]').map(marker => marker.text());
    expect(wrapper.getComponent(TimelineOperationAxis).props('planningMode')).toBe(true);
    expect(wrapper.get('.scale-operation-label').text()).toBe('按键');
    expect(wrapper.get('.scale-time-label').text()).toBe('时间');
    expect(markers()).toEqual(['R', '3']);
    await wrapper.setProps({ timelineTopology: { teamSlots: [third, empty, first] }, actors: actors.toReversed() });
    expect(markers()).toEqual(['R', '1']);
    await wrapper.get('[data-testid="workbench-timeline-operation-marker"][data-input-action-id="switch"]').trigger('click');
    expect(wrapper.emitted('select-action')?.at(-1)).toEqual(['switch']);
    await wrapper.setProps({ cnOverlayLayers: { operations: false } });
    expect(wrapper.findComponent(TimelineOperationAxis).exists()).toBe(false);
    expect(wrapper.get('.scale-spacer').text()).toBe('时间');
    await wrapper.setProps({ cnOverlayLayers: { operations: true } });
    expect(markers()).toEqual(['R', '1']);
    wrapper.unmount();
  });
  it('uses one noninteractive canvas curtain per closed campaign interval and keeps ruler review selection', async () => {
    const intervals = [
      { clock: 'campaign', startElapsedMs: 500, endElapsedMs: 2600, refs: [{ skillId: 10101013 }] },
      { clock: 'combat', startElapsedMs: 500, endElapsedMs: 2600 },
      { clock: 'campaign', startElapsedMs: 5000, endElapsedMs: null },
    ];
    const recordedPauseWindows = [
      { startMs: 500, endMs: 2600, axisStartMs: 620, axisEndMs: 2740, reviewIds: ['start', 'end'] },
    ];
    const wrapper = mount(TimelineGridPreview, { props: createTimelineProps({
      compactPlanning: true, planningMode: true, durationMs: 10000,
      clockTrace: { source: 'predicted', intervals }, clockSkillNames: { 10101013: '星决演出' }, recordedPauseWindows,
    }) });
    const curtains = () => wrapper.findAll('[data-testid="cn-timestop-curtain"]');
    expect(curtains()).toHaveLength(1);
    expect(curtains()[0].element.parentElement.classList.contains('timeline-canvas')).toBe(true);
    expect(curtains()[0].attributes('style')).toContain('left: 5%');
    expect(curtains()[0].attributes('aria-hidden')).toBe('true');
    expect(curtains()[0].text()).toBe('');
    expect(curtains()[0].find('[data-testid="cn-timestop-duration"]').exists()).toBe(false);
    const scale = wrapper.get('[data-testid="workbench-timeline-scale-track"]');
    const ruler = scale.get('[data-testid="cn-timestop-ruler"]');
    expect(ruler.get('[data-testid="cn-timestop-duration"]').text()).toBe('2.1s');
    expect(ruler.attributes('data-cn-tooltip')).toContain('按原表 Cull 估算 · 星决演出 · 0.5–2.6s');
    expect(ruler.attributes('title')).toBeUndefined();
    const action = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-a"]');
    await action.trigger('click');
    expect(wrapper.emitted('select-action').at(-1)?.[0]).toMatchObject({ actionId: 'action-a' });

    await wrapper.setProps({ clockTrace: { source: 'protocol', origin: 'room-sync', intervals } });
    expect(curtains()).toHaveLength(1);
    const recorded = wrapper.get('[data-testid="cn-recorded-pause"]');
    expect(recorded.attributes('data-cn-tooltip')).toContain('实录同步停表');
    expect(recorded.attributes('data-cn-tooltip')).toContain('按到包时刻对齐');
    expect(recorded.attributes('data-start-ms')).toBe('620');
    await recorded.trigger('click');
    expect(wrapper.emitted('select-timeline-review').at(-1)?.[0]).toEqual({ ids: ['start', 'end'], timeMs: 620 });

    await wrapper.setProps({ cnOverlayLayers: { timeStop: false } });
    expect(curtains()).toHaveLength(0);
    expect(wrapper.find('[data-testid="cn-recorded-pause"]').exists()).toBe(false);
    expect(scale.find('[data-testid="cn-timestop-duration"]').exists()).toBe(false);
    await wrapper.setProps({ clockTrace: null, cnOverlayLayers: {} });
    expect(curtains()).toHaveLength(1);
    wrapper.unmount();
  });

  it('locks neighboring duration chips to a single ruler row and omits colliding text without stretching curtains', async () => {
    const intervals = [
      { clock: 'campaign', startElapsedMs: 0, endElapsedMs: 1000 },
      { clock: 'campaign', startElapsedMs: 1020, endElapsedMs: 1870 },
      { clock: 'campaign', startElapsedMs: 1890, endElapsedMs: 3540 },
      { clock: 'campaign', startElapsedMs: 29900, endElapsedMs: 30000 },
    ];
    const wrapper = mount(TimelineGridPreview, { props: createTimelineProps({
      planningMode: true, compactPlanning: true, durationMs: 30000,
      clockTrace: { source: 'predicted', intervals },
    }) });
    const scaleHeader = wrapper.get('.timeline-scale');
    expect(scaleHeader.element.style.getPropertyValue('--timestop-ruler-rows')).toBe('1');
    const scale = wrapper.get('[data-testid="workbench-timeline-scale-track"]');
    const chips = scale.findAll('[data-testid="cn-timestop-ruler"]');
    expect(chips).toHaveLength(4);
    const rows = chips.map(chip => Number(chip.element.style.getPropertyValue('--timestop-row')));
    expect(rows).toEqual([0, 0, 0, 0]);
    const visibleChips = chips.filter(chip => chip.attributes('data-text-omitted') !== 'true');
    const omittedChips = chips.filter(chip => chip.attributes('data-text-omitted') === 'true');
    expect(omittedChips.length).toBeGreaterThan(0);
    expect(visibleChips.length).toBeGreaterThanOrEqual(2);
    expect(visibleChips[0].text()).toBe('1s');
    expect(visibleChips.at(-1).text()).toBe('0.1s');
    const width = parseFloat(scale.element.style.width);
    chips.forEach((chip) => {
      const { left, width: chipWidth } = chip.element.style;
      expect(parseFloat(left)).toBeGreaterThanOrEqual(0);
      expect(parseFloat(left) + parseFloat(chipWidth)).toBeLessThanOrEqual(width + 0.01);
      expect(chip.attributes('data-cn-tooltip')).toContain('停表');
    });
    visibleChips.forEach((chip, i) => {
      expect(chip.find('[data-testid="cn-timestop-duration"]').exists()).toBe(true);
      const prior = visibleChips[i - 1];
      if (prior) expect(parseFloat(chip.element.style.left)).toBeGreaterThanOrEqual(
        parseFloat(prior.element.style.left) + parseFloat(prior.element.style.width) + 3);
    });
    omittedChips.forEach((chip) => {
      expect(chip.find('[data-testid="cn-timestop-duration"]').exists()).toBe(false);
      expect(chip.text()).toBe('');
      expect(chip.classes()).toContain('is-text-omitted');
    });
    expect(wrapper.findAll('[data-testid="cn-timestop-curtain"]')).toHaveLength(4);
    expect(wrapper.findAll('[data-testid="cn-timestop-curtain"]').every(curtain =>
      curtain.element.style.width.endsWith('%') && !curtain.text())).toBe(true);
    wrapper.unmount();
  });

  it('passes actual compact track density into every lane header', async () => {
    const wrapper = mount(TimelineGridPreview, { props: createTimelineProps({
      compactPlanning: true, planningMode: true, cnTrackDensity: 'compact',
    }) });
    const headers = () => wrapper.findAll('.cn-lane-header-controls');
    expect(wrapper.attributes('data-cn-track-density')).toBe('compact');
    expect(headers().length).toBeGreaterThan(0);
    expect(headers().every(header => header.classes().includes('is-compact'))).toBe(true);
    await wrapper.setProps({ cnTrackDensity: 'standard' });
    expect(wrapper.attributes('data-cn-track-density')).toBe('standard');
    expect(headers().every(header => !header.classes().includes('is-compact'))).toBe(true);
    wrapper.unmount();
  });

  it('moves keyboard focus to the newly clicked action without scrolling the lane',async()=>{
    const wrapper=mount(TimelineGridPreview,{attachTo:document.body,props:createTimelineProps()});
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect=()=>createRect(0,0,600,240);
    const first=wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-a"]');
    const second=wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-b"]');
    first.element.focus();expect(document.activeElement).toBe(first.element);
    second.element.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,button:0,clientX:220}));
    window.dispatchEvent(new MouseEvent('pointerup',{clientX:220}));await nextTick();
    expect(document.activeElement).toBe(second.element);await second.trigger('keydown',{key:'Delete'});
    expect(wrapper.emitted('delete-selected-actions')?.at(-1)?.[0]).toEqual({actionIds:['action-b']});wrapper.unmount();
  });
  it('hands numeric-input focus to a planning action when committing a Shift range selection',async()=>{
    const input=document.createElement('input');input.type='number';input.value='100';document.body.append(input);
    const wrapper=mount(TimelineGridPreview,{attachTo:document.body,props:createTimelineProps({planningMode:true,selectedActionIds:['action-a']})});
    const action=wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-b"]');
    try{
      input.focus();expect(document.activeElement).toBe(input);
      action.element.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,button:0,shiftKey:true}));
      action.element.dispatchEvent(new MouseEvent('click',{bubbles:true,shiftKey:true}));await nextTick();
      expect(wrapper.emitted('select-action')?.at(-1)?.[0]).toEqual({actionId:'action-b',mode:'range'});
      expect(document.activeElement).toBe(action.element);expect(input.value).toBe('100');
    }finally{wrapper.unmount();input.remove();}
  });
  it('tracks content coordinates when the viewport scrolls during a captured pointer drag', async()=>{
    const wrapper=mount(TimelineGridPreview,{attachTo:document.body,props:createTimelineProps({planningMode:true,snapMs:20})});
    let left=100;
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect=()=>createRect(left,0,600,240);
    const action=wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-a"]');
    action.element.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,button:0,clientX:120}));
    window.dispatchEvent(new MouseEvent('pointermove',{clientX:160}));
    left=0;
    // A wheel scroll need not dispatch another pointermove before release.
    window.dispatchEvent(new MouseEvent('pointerup',{clientX:160}));await nextTick();
    expect(wrapper.emitted('move-selected-actions')?.at(-1)?.[0]).toMatchObject({offsetMs:700});wrapper.unmount();
  });
  it('preserves selection when a canceled drag dispatches a delayed release click',async()=>{
    const wrapper=mount(TimelineGridPreview,{attachTo:document.body,props:createTimelineProps({selectedActionIds:['action-a','action-b']})});
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect=()=>createRect(0,0,600,240);
    const action=wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-a"]');
    action.element.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,button:0,clientX:20}));
    window.dispatchEvent(new MouseEvent('pointermove',{clientX:60}));
    window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
    await new Promise(resolve=>setTimeout(resolve,10));
    window.dispatchEvent(new MouseEvent('pointerup',{clientX:60}));await action.trigger('click');
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();expect(wrapper.emitted('select-action')).toBeUndefined();
    action.element.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,button:0,clientX:20}));
    window.dispatchEvent(new MouseEvent('pointerup',{clientX:20}));await action.trigger('click');
    expect(wrapper.emitted('select-action')?.at(-1)?.[0]).toMatchObject({actionId:'action-a',mode:'replace'});wrapper.unmount();
  });
  it('uses duration-aware track width, readable ticks, and emits duration changes', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({ durationMs: 120_000 }),
    });

    const track = wrapper.get('[data-testid="workbench-timeline-scale-track"]');
    expect(track.attributes('style')).toContain('width: 2880px');
    const ticks = track.findAll(
      '[data-testid="workbench-timeline-scale-tick"]'
    );
    expect(ticks[0].text()).toBe('0s');
    expect(ticks.at(-1).text()).toBe('120s');
    expect(ticks.some(tick => tick.text() === '60s')).toBe(true);

    await wrapper
      .get('[data-testid="workbench-timeline-duration-select"]')
      .setValue('180000');
    expect(wrapper.emitted('update-duration')?.at(-1)?.[0]).toBe(180_000);
  });

  it('uses the runtime semantic form and effective occupancy for action width and text', () => {
    const action = createAction({
      id: 'jade-special-charged',
      name: '重击',
      actorId: 'actor-a',
      startMs: 0,
    });
    action.durationMs = (310 * 1000) / 60;
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actions: [action],
        durationMs: 10_000,
        verifiedCombatRuntime: {
          actionResolutionById: new Map([
            [
              action.id,
              {
                actionBinding: {
                  semanticIdentity: 'xiaoyu-charged-special',
                  semanticName: '特殊重击',
                  publicControlSkillId: 10101010,
                  executionControlSkillId: 10101042,
                  selectedSubSkillIndex: 0,
                  animationDurationFrames: 280,
                  effectiveOccupancyFrames: 90,
                  actualDurationMs: (90 * 1000) / 60,
                  actualDurationFrames: 90,
                  actualDurationMs: (90 * 1000) / 60,
                },
              },
            ],
          ]),
        },
      }),
    });

    const block = wrapper.get(
      '[data-testid="workbench-timeline-action"][data-action-id="jade-special-charged"]'
    );
    expect(block.text()).toContain('特殊重击');
    expect(block.text()).toContain('90F');
    expect(block.text()).toContain('control 10101042/sub0');
    expect(block.attributes('data-cn-tooltip')).toContain('特殊重击');
    expect(block.attributes('data-cn-tooltip')).toContain('control 10101042/sub0');
    expect(block.attributes('title')).toBeUndefined();
    expect(readStyleNumber(block.attributes('style'), 'width')).toBeCloseTo(
      (90 / 600) * 100,
      4
    );
  });

  it('uses the replayed input selection name when the resolution only carries execution timing', () => {
    const action = createAction({
      id: 'charged-stage-two',
      name: '重击',
      actorId: 'actor-a',
      startMs: 0,
    });
    const actionResolution = {
      actionBinding: {
        executionControlSkillId: 424242,
        selectedSubSkillIndex: 0,
        actualDurationFrames: 71,
        actualDurationMs: (71 * 1000) / 60,
      },
    };
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actions: [action],
        durationMs: 10_000,
        verifiedCombatRuntime: {
          specialResourceRuntime: {
            actionResolutionById: new Map([[action.id, actionResolution]]),
            selectionByActionId: new Map([
              [
                action.id,
                {
                  semanticName: '重击',
                  selectedInputIdentity: 'charged-stage-two',
                  inputSelector: {
                    options: [
                      {
                        selectorIdentity: 'charged-stage-one',
                        label: '重击1段',
                      },
                      {
                        selectorIdentity: 'charged-stage-two',
                        label: '重击2段',
                      },
                    ],
                  },
                },
              ],
            ]),
          },
        },
      }),
    });

    const block = wrapper.get(
      '[data-testid="workbench-timeline-action"][data-action-id="charged-stage-two"]'
    );
    expect(block.text()).toContain('重击2段');
    expect(block.text()).toContain('71F');
    expect(block.text()).toContain('control 424242/sub0');
  });

  it('exposes free and constraint-assisted placement as an explicit mode choice', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actionPlacementMode: 'free',
        actionPlacementProposal: { status: 'valid' },
      }),
    });
    const timeline = wrapper.get(
      '[data-testid="workbench-timeline-grid-preview"]'
    );
    const options = wrapper.findAll(
      '[data-testid="workbench-action-placement-mode-option"]'
    );

    expect(timeline.attributes()).toMatchObject({
      'data-action-placement-mode': 'free',
      'data-action-placement-status': 'valid',
    });
    expect(options.map(option => option.attributes('data-mode'))).toEqual([
      'free',
      'assisted',
    ]);
    expect(options[0].attributes('aria-pressed')).toBe('true');

    await options[1].trigger('click');
    expect(wrapper.emitted('update-action-placement-mode')?.at(-1)?.[0]).toBe(
      'assisted'
    );
  });

  it('renders requested and suggested frame guides with an assisted ghost', () => {
    const requestedAction = {
      ...createAction({
        id: 'action-a',
        name: '普通攻击',
        actorId: 'actor-a',
        startMs: 500,
      }),
      laneId: 'actor-a',
      label: '普通攻击',
    };
    const suggestedAction = {
      ...requestedAction,
      startMs: 1000,
    };
    const proposal = {
      status: 'adjustable',
      committable: true,
      requestedStartMs: 500,
      suggestedStartMs: 1000,
      adjustments: [{ message: '同轨动作占用' }],
    };
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actionPlacementMode: 'assisted',
        actionPlacementProposal: proposal,
        actionPlacementPreview: {
          active: true,
          kind: 'move',
          proposal,
          requestedActions: [requestedAction],
          proposedActions: [suggestedAction],
        },
      }),
    });

    const ghost = wrapper.get(
      '[data-testid="workbench-action-placement-ghost"]'
    );
    expect(
      wrapper
        .get('[data-testid="workbench-action-placement-request-guide"]')
        .text()
    ).toBe('30F');
    expect(
      wrapper
        .get('[data-testid="workbench-action-placement-suggested-guide"]')
        .text()
    ).toBe('60F');
    expect(ghost.attributes()).toMatchObject({
      'data-action-id': 'action-a',
      'data-lane-id': 'actor-a',
      'data-placement-status': 'adjustable',
      'data-requested-start-ms': '500',
      'data-suggested-start-ms': '1000',
    });
    expect(readStyleNumber(ghost.attributes('style'), 'left')).toBeCloseTo(
      100 / 3,
      4
    );
    expect(ghost.text()).toContain('普通攻击60F');
  });

  it('previews and clears an existing action pointer drag before commit', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps(),
    });
    const lane = wrapper.get('[data-testid="workbench-timeline-lane"]');
    lane.element.getBoundingClientRect = () => createRect(0, 0, 600, 240);
    const action = wrapper.get(
      '[data-testid="workbench-timeline-action"][data-action-id="action-a"]'
    );

    action.element.dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: 0,
        clientY: 20,
      })
    );
    window.dispatchEvent(
      new MouseEvent('pointermove', {
        bubbles: true,
        clientX: 200,
        clientY: 20,
      })
    );
    await nextTick();
    expect(wrapper.emitted('preview-action-placement')?.at(-1)?.[0]).toEqual({
      kind: 'move',
      actionIds: ['action-a'],
      primaryActionId: 'action-a',
      offsetMs: 1000,
      targetLaneId: null,
    });

    window.dispatchEvent(
      new MouseEvent('pointerup', {
        bubbles: true,
        clientX: 200,
        clientY: 20,
      })
    );
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')?.at(-1)?.[0]).toEqual({
      actionIds: ['action-a'],
      primaryActionId: 'action-a',
      offsetMs: 1000,
      targetLaneId: null,
    });
    expect(wrapper.emitted('clear-action-placement-preview')).toHaveLength(1);
    wrapper.unmount();
  });

  it('renders the official icon, action kind, and frame duration on action blocks', () => {
    const action = {
      ...createAction({
        id: 'action-a',
        name: '普通攻击',
        actorId: 'actor-a',
        startMs: 0,
      }),
      actionKind: 'normal-attack',
      durationMs: 1000,
      icon: 'tex_icon_skill_109001_00.png',
    };
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({ actions: [action] }),
    });
    const block = wrapper.get(
      '[data-testid="workbench-timeline-action"][data-action-id="action-a"]'
    );

    expect(block.get('img.action-image-icon').attributes('src')).toBe(
      '/assets/actions/tex_icon_skill_109001_00.png'
    );
    expect(block.text()).toContain('普通攻击 · 60F');
    expect(readStyleNumber(block.attributes('style'), 'width')).toBeCloseTo(
      100 / 3,
      4
    );
  });

  it('renders a zero-duration switch as an exact-frame avatar marker instead of an action block', async () => {
    const actors = [
      { id: 'actor-a', characterId: 109001, name: '末音' },
      { id: 'actor-b', characterId: 101003, name: '寒悠悠' },
    ];
    const switchAction = {
      id: 'switch-b',
      name: '切人',
      type: 'switch',
      actorId: 'actor-a',
      actor: actors[0],
      targetActorId: 'actor-b',
      targetActor: actors[1],
      targetCharacterId: 101003,
      startMs: 1500,
      startFrame: 90,
      endFrame: 90,
      durationMs: 0,
      durationFrames: 0,
    };
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actors,
        actions: [
          createAction({
            id: 'action-a',
            name: '普通攻击',
            actorId: 'actor-a',
            startMs: 0,
          }),
          switchAction,
        ],
        selectedActionId: 'switch-b',
      }),
    });
    await vi.dynamicImportSettled();
    await flushPromises();
    await nextTick();
    const marker = wrapper.get(
      '[data-testid="workbench-timeline-action"][data-switch-event="true"]'
    );

    expect(marker.classes()).toContain('switch-event-marker');
    expect(marker.classes()).not.toContain('action-block');
    expect(marker.attributes('title')).toBeUndefined();
    expect(marker.attributes('data-cn-tooltip')).toBeTruthy();
    expect(marker.attributes()).toMatchObject({
      'data-action-id': 'switch-b',
      'data-start-frame': '90',
      'data-duration-ms': '0',
      'data-duration-frames': '0',
      'data-target-character-id': '101003',
    });
    expect(readStyleNumber(marker.attributes('style'), 'left')).toBe(50);
    expect(marker.get('.switch-event-frame-label').text()).toBe('90F');
    expect(marker.get('.switch-event-avatar img').attributes('src')).toBe(
      '/assets/characters/101003.png'
    );
    expect(marker.find('.duration-handle').exists()).toBe(false);
    expect(wrapper.find('.action-block.type-switch').exists()).toBe(false);

    await marker.trigger('click');
    expect(wrapper.emitted('select-action')?.at(-1)?.[0]).toEqual({
      actionId: 'switch-b',
      mode: 'replace',
    });
    expect(wrapper.emitted('select-timeline-frame')?.at(-1)?.[0]).toMatchObject(
      { frameIndex: 90, source: 'timeline-action' }
    );
  });

  it('moves switch avatar marker strictly 1x without double-offset in planningMode and syncs frameIndex during non-planning drag', async () => {
    const actors = [
      { id: 'actor-a', characterId: 101010, name: '小玉' },
      { id: 'actor-b', characterId: 109002, name: '夏儿' },
    ];
    const switchAction = {
      id: 'switch-1',
      name: '切人',
      type: 'switch',
      actorId: 'actor-a',
      actor: actors[0],
      targetActorId: 'actor-b',
      targetActor: actors[1],
      targetCharacterId: 109002,
      startMs: 2000,
      durationMs: 0,
      durationFrames: 0,
    };
    const derivedEnter = {
      ...createAction({
        id: 'switch-1:enter',
        name: '入场星携',
        actorId: 'actor-b',
        startMs: 2000,
      }),
      sourceTriggeredFragment: true,
      sourceInputActionId: 'switch-1',
      sourceSwitchTriggerPhase: 'on-enter',
    };

    const planningWrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: true,
        compactPlanning: true,
        durationMs: 10000,
        snapMs: 20,
        actors,
        actions: [switchAction, derivedEnter],
      }),
    });
    await vi.dynamicImportSettled();
    await flushPromises();
    await nextTick();
    planningWrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect =
      () => createRect(0, 0, 1000, 240);
    const marker = planningWrapper.get(
      '[data-testid="workbench-timeline-action"][data-switch-event="true"]'
    );
    const enterBlock = planningWrapper.get(
      '[data-testid="workbench-timeline-action"][data-action-id="switch-1:enter"]'
    );
    expect(readStyleNumber(marker.attributes('style'), 'left')).toBeCloseTo(20, 4);
    expect(readStyleNumber(enterBlock.attributes('style'), 'left')).toBeCloseTo(20, 4);

    marker.element.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 200 })
    );
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 300 }));
    await nextTick();

    // Dragging +100px on 1000px / 10000ms = +1000ms -> 3000ms -> 30% (must NOT be 40% / 2x)
    expect(readStyleNumber(marker.attributes('style'), 'left')).toBeCloseTo(30, 4);
    expect(marker.attributes('data-start-frame')).toBe('180');
    expect(marker.get('.switch-event-frame-label').text()).toBe('180F');
    expect(readStyleNumber(enterBlock.attributes('style'), 'left')).toBeCloseTo(30, 4);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();
    planningWrapper.unmount();

    // Non-planningMode: marker left% and frame label both shift 1x via previewOffsetMs
    const standardWrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: false,
        durationMs: 10000,
        snapMs: 100,
        actors,
        actions: [switchAction],
      }),
    });
    await vi.dynamicImportSettled();
    await flushPromises();
    await nextTick();
    standardWrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect =
      () => createRect(0, 0, 1000, 240);
    const stdMarker = standardWrapper.get(
      '[data-testid="workbench-timeline-action"][data-switch-event="true"]'
    );
    stdMarker.element.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 200 })
    );
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 250 }));
    await nextTick();
    expect(readStyleNumber(stdMarker.attributes('style'), 'left')).toBeCloseTo(25, 4);
    expect(stdMarker.attributes('data-start-frame')).toBe('150');
    expect(stdMarker.get('.switch-event-frame-label').text()).toBe('150F');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();
    standardWrapper.unmount();
  });

  it('ripple-drags all subsequent editable actions and switches when dragging a single switch marker, preserves earlier actions, supports Escape cancel, and respects explicit multi-selection', async () => {
    const actors = [
      { id: 'actor-a', characterId: 101010, name: '小玉' },
      { id: 'actor-b', characterId: 109002, name: '夏儿' },
      { id: 'actor-c', characterId: 101008, name: '佩佩' },
    ];
    const actions = [
      createAction({ id: 'action-before', name: '先手技', actorId: 'actor-a', startMs: 400 }),
      {
        id: 'switch-1',
        name: '切人1',
        type: 'switch',
        actorId: 'actor-a',
        actor: actors[0],
        targetActorId: 'actor-b',
        targetActor: actors[1],
        targetCharacterId: 109002,
        startMs: 2000,
        durationMs: 0,
      },
      {
        ...createAction({ id: 'switch-1:enter', name: '入场星携', actorId: 'actor-b', startMs: 2000 }),
        sourceTriggeredFragment: true,
        sourceInputActionId: 'switch-1',
        sourceSwitchTriggerPhase: 'on-enter',
      },
      createAction({ id: 'action-after', name: '后续技', actorId: 'actor-b', startMs: 2600 }),
      createAction({ id: 'joint-hero', name: '星结合击', actorId: 'actor-b', startMs: 3600 }),
      {
        ...createAction({ id: 'pet-joint:joint-hero', name: '星结合击', actorId: 'actor-b', startMs: 3600 }),
        type: 'kiboEvent',
        sourceTriggeredFragment: true,
        sourceInputActionId: 'joint-hero',
        pairedJointAttack: true,
      },
      {
        id: 'switch-2',
        name: '切人2',
        type: 'switch',
        actorId: 'actor-b',
        actor: actors[1],
        targetActorId: 'actor-c',
        targetActor: actors[2],
        targetCharacterId: 101008,
        startMs: 5000,
        durationMs: 0,
      },
      createAction({ id: 'action-tail', name: '尾段技', actorId: 'actor-c', startMs: 5600 }),
    ];

    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: true,
        compactPlanning: true,
        durationMs: 10000,
        snapMs: 20,
        actors,
        actions,
      }),
    });
    await vi.dynamicImportSettled();
    await flushPromises();
    await nextTick();
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect =
      () => createRect(0, 0, 1000, 240);

    const switch1 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="switch-1"]');
    const beforeBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-before"]');
    const enterBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="switch-1:enter"]');
    const afterBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-after"]');
    const switch2 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="switch-2"]');
    const tailBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="action-tail"]');

    // Drag switch-1 right by +40px (+400ms), then cancel with Escape
    switch1.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 200 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 240 }));
    await nextTick();

    expect(Number(beforeBlock.attributes('data-start-ms'))).toBe(400);
    expect(Number(switch1.attributes('data-start-ms'))).toBe(2400);
    expect(readStyleNumber(switch1.attributes('style'), 'left')).toBeCloseTo(24, 4);
    expect(Number(enterBlock.attributes('data-start-ms'))).toBe(2400);
    expect(Number(afterBlock.attributes('data-start-ms'))).toBe(3000);
    expect(Number(switch2.attributes('data-start-ms'))).toBe(5400);
    expect(readStyleNumber(switch2.attributes('style'), 'left')).toBeCloseTo(54, 4);
    expect(Number(tailBlock.attributes('data-start-ms'))).toBe(6000);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();
    expect(wrapper.emitted('clear-action-placement-preview')).toHaveLength(1);
    expect(Number(switch1.attributes('data-start-ms'))).toBe(2000);
    expect(Number(afterBlock.attributes('data-start-ms'))).toBe(2600);
    expect(Number(tailBlock.attributes('data-start-ms'))).toBe(5600);

    // Drag switch-1 right again by +400ms and commit on pointerup
    switch1.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 200 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 240 }));
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 240 }));
    await nextTick();

    const movePayload = wrapper.emitted('move-selected-actions')?.at(-1)?.[0];
    expect(movePayload).toMatchObject({
      primaryActionId: 'switch-1',
      offsetMs: 400,
      targetLaneId: null,
    });
    expect(movePayload.actionIds).toEqual([
      'switch-1',
      'action-after',
      'joint-hero',
      'switch-2',
      'action-tail',
    ]);

    // Explicit multi-selection preserves user's chosen subset instead of ripple
    await wrapper.setProps({ selectedActionIds: ['switch-1', 'action-before'] });
    switch1.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 200 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 220 }));
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 220 }));
    await nextTick();
    const multiPayload = wrapper.emitted('move-selected-actions')?.at(-1)?.[0];
    expect(multiPayload.actionIds).toEqual(['action-before', 'switch-1']);
    expect(multiPayload.offsetMs).toBe(200);
    wrapper.unmount();
  });

  it('renders switch-triggered star-carry children as selectable read-only actions', async () => {
    const derivedAction = {
      ...createAction({
        id: 'switch-b-on-enter-actor-b',
        name: '入场星携技',
        actorId: 'actor-b',
        startMs: 1500,
      }),
      durationMs: 1200,
      parentActionId: 'switch-b',
      actionKind: 'star-carry',
      readOnly: true,
      derivedAction: {
        kind: 'switch-triggered-star-carry',
        parentActionId: 'switch-b',
        readOnly: true,
      },
      switchTriggerBinding: {
        contractName: 'AzPrSwitchTriggerBinding',
        bindingId: 'switch-b|on-enter|actor-b',
        switchEventId: 'switch-b',
        triggerPhase: 'on-enter',
        resolutionStatus: 'applied',
      },
    };
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actions: [derivedAction],
        selectedActionId: derivedAction.id,
      }),
    });
    const block = wrapper.get(
      `[data-testid="workbench-timeline-action"][data-action-id="${derivedAction.id}"]`
    );

    expect(block.classes()).toContain('derived-readonly');
    expect(block.attributes()).toMatchObject({
      'data-derived-action-kind': 'switch-triggered-star-carry',
      'data-parent-action-id': 'switch-b',
      'data-read-only': 'true',
    });
    expect(block.text()).toContain('入场触发');
    expect(block.find('.duration-handle').exists()).toBe(false);

    await block.trigger('click');
    expect(wrapper.emitted('select-action')?.at(-1)?.[0]).toEqual({
      actionId: derivedAction.id,
      mode: 'replace',
    });

    await block.trigger('keydown', { key: 'Delete' });
    await block.trigger('keydown', { key: 'ArrowRight' });
    await block.trigger('contextmenu', { clientX: 20, clientY: 20 });
    expect(wrapper.emitted('delete-selected-actions')).toBeUndefined();
    expect(wrapper.emitted('shift-selected-actions')).toBeUndefined();
    expect(wrapper.emitted('open-action-context-menu')).toBeUndefined();
  });

  it('accepts action-library entries from the standard text drag payload', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps(),
    });
    const serializedEntry = serializeWorkbenchTimelineEntry({
      type: 'resource',
      label: '资源',
    });
    const dataTransfer = {
      dropEffect: 'none',
      getData(type) {
        return type === 'text/plain' ? serializedEntry : '';
      },
    };
    const actorLane = wrapper.find(
      '[data-testid="workbench-timeline-row"][data-lane-id="actor-a"]'
    );

    await actorLane.trigger('dragover', { dataTransfer, clientX: 0 });
    expect(dataTransfer.dropEffect).toBe('copy');
    await actorLane.trigger('drop', { dataTransfer, clientX: 0 });
    expect(wrapper.emitted('insert-timeline-entry')?.at(-1)?.[0]).toMatchObject(
      {
        entry: { type: 'resource', label: '资源' },
        laneId: 'actor-a',
        laneKind: 'actor-action',
        actorId: 'actor-a',
        startMs: 0,
      }
    );
  });

  it('prefers main flow selection over legacy selection props', () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        selectedActionId: 'action-a',
        selectedStateCurvePointId: 'legacy-state-point',
        runtimeFocusSource: 'legacy-source',
        flowModel: {
          mainFlowSelection: {
            selectedActionId: 'action-b',
            selectedStateCurvePointId: 'flow-state-point',
            runtimeFocusSource: 'workbench-flow-panel',
          },
        },
      }),
    });

    const timeline = wrapper.find(
      '[data-testid="workbench-timeline-grid-preview"]'
    );
    expect(timeline.attributes()).toMatchObject({
      'data-flow-selected-action-id': 'action-b',
      'data-flow-selected-state-curve-point-id': 'flow-state-point',
      'data-flow-runtime-focus-source': 'workbench-flow-panel',
    });
    expect(
      wrapper
        .find(
          '[data-testid="workbench-timeline-action"][data-action-id="action-a"]'
        )
        .classes()
    ).not.toContain('selected');
    expect(
      wrapper
        .find(
          '[data-testid="workbench-timeline-action"][data-action-id="action-b"]'
        )
        .classes()
    ).toContain('selected');
  });

  it('uses an injected main flow command surface for sparse runtime curve nodes', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        runtimeStateCurves: createRuntimeTimelineStateCurves(),
        runtimeStatePointContexts: [
          { statePointId: 'runtime-hp-a', row: { sourceDeltaId: 'hp-a' } },
        ],
        mainFlowCommandSurface: createInjectedMainFlowCommandSurface(),
      }),
    });

    const marker = wrapper.find(
      '[data-testid="workbench-timeline-state-curve-node"][data-state-point-id="runtime-hp-a"]'
    );
    expect(marker.exists()).toBe(true);

    await marker.trigger('click');

    expect(getLastDispatchedFlowAction(wrapper)).toMatchObject({
      kind: 'select-runtime-state-point',
      source: 'timeline-surface-test',
      actionId: 'action-a',
      statePointId: 'runtime-hp-a',
      canRun: true,
      payload: {
        statePointIds: ['runtime-hp-a'],
        preserveStateCurveFilters: true,
        timelineFrame: {
          frameIndex: 72,
          timeMs: 1200,
          statePointId: 'runtime-hp-a',
          source: 'timeline-runtime-curve',
        },
      },
    });
  });

  it('uses curve nodes as the only exact-frame numeric review targets', async () => {
    const surface = createInjectedMainFlowCommandSurface();
    const runtimeStatePointContexts = [
      createRuntimeEventContext({
        sourceDeltaId: 'hp-a',
        statePointId: 'state-hp',
        actionId: 'action-a',
        trackKey: 'enemyHpDamage',
        frameIndex: 72,
        timeMs: 1200,
        hpDelta: 100,
      }),
      createRuntimeEventContext({
        sourceDeltaId: 'toughness-a',
        statePointId: 'state-toughness',
        actionId: 'action-a',
        trackKey: 'enemyToughnessDamage',
        frameIndex: 108,
        timeMs: 1800,
        toughnessDelta: 20,
      }),
      createRuntimeEventContext({
        sourceDeltaId: 'energy-b',
        statePointId: 'state-resource',
        actionId: 'action-b',
        actorId: 'actor-b',
        actorName: '寒悠悠',
        trackKey: 'selfEnergyChange',
        frameIndex: 90,
        timeMs: 1500,
        energyDelta: 50,
        stateSnapshot: {
          before: { selfEnergy: { currentValue: 0 } },
          after: { selfEnergy: { currentValue: 50 } },
        },
      }),
    ];
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        runtimeStateCurves: createRuntimeTimelineStateCurves(),
        runtimeStatePointContexts,
        mainFlowCommandSurface: surface,
      }),
    });

    expect(
      wrapper.findAll('[data-testid="workbench-timeline-runtime-event-marker"]')
    ).toHaveLength(0);
    expect(
      wrapper.findAll('[data-testid="workbench-timeline-state-curve-marker"]')
    ).toHaveLength(0);
    expect(
      wrapper.findAll(
        '[data-testid="workbench-timeline-state-curve-breakpoint"]'
      )
    ).toHaveLength(0);
    const markers = wrapper.findAll(
      '[data-testid="workbench-timeline-state-curve-node"]'
    );
    expect(markers).toHaveLength(3);

    const hpNode = wrapper.get(
      '[data-testid="workbench-timeline-state-curve-node"][data-state-point-id="state-hp"]'
    );
    await hpNode.trigger('click');
    expect(wrapper.emitted('select-timeline-frame')?.at(-1)?.[0]).toEqual({
      frameIndex: 72,
      timeMs: 1200,
      statePointId: 'state-hp',
      source: 'timeline-runtime-curve',
    });
    expect(getLastDispatchedFlowAction(wrapper)).toMatchObject({
      kind: 'select-runtime-state-point',
      source: 'timeline-surface-test',
      actionId: 'action-a',
      statePointId: 'state-hp',
      payload: {
        statePointIds: ['state-hp'],
        preserveStateCurveFilters: true,
      },
    });
  });

  it('clusters dense same-action changes into one semantic node without losing ids', async () => {
    const runtimeStateCurves = createRuntimeTimelineStateCurves();
    runtimeStateCurves.enemy.points = [
      {
        sourceDeltaId: 'dense-hp-1',
        actionId: 'action-a',
        trackKey: 'enemyHpDamage',
        frameIndex: 30,
        timeMs: 500,
        hpDelta: 10,
        stateSnapshot: { after: { enemyHp: { currentValue: 990 } } },
      },
      {
        sourceDeltaId: 'dense-hp-2',
        actionId: 'action-a',
        trackKey: 'enemyHpDamage',
        frameIndex: 33,
        timeMs: 550,
        hpDelta: 20,
        stateSnapshot: { after: { enemyHp: { currentValue: 970 } } },
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        durationMs: 30000,
        runtimeStateCurves,
        runtimeStatePointContexts: [
          createRuntimeEventContext({
            sourceDeltaId: 'dense-hp-1',
            statePointId: 'dense-state-1',
            actionId: 'action-a',
            trackKey: 'enemyHpDamage',
            frameIndex: 30,
            timeMs: 500,
            hpDelta: 10,
          }),
          createRuntimeEventContext({
            sourceDeltaId: 'dense-hp-2',
            statePointId: 'dense-state-2',
            actionId: 'action-a',
            trackKey: 'enemyHpDamage',
            frameIndex: 33,
            timeMs: 550,
            hpDelta: 20,
          }),
        ],
        mainFlowCommandSurface: createInjectedMainFlowCommandSurface(),
      }),
    });

    const markers = wrapper
      .get(
        '[data-testid="workbench-timeline-row"][data-lane-id="enemy-hp-curve"]'
      )
      .findAll('[data-testid="workbench-timeline-state-curve-node"]');
    expect(markers).toHaveLength(1);
    expect(markers[0].attributes()).toMatchObject({
      'data-event-count': '2',
      'data-state-point-ids': 'dense-state-1,dense-state-2',
    });
    await markers[0].trigger('click');
    expect(wrapper.emitted('select-timeline-frame')?.at(-1)?.[0]).toMatchObject(
      {
        frameIndex: 33,
        statePointId: 'dense-state-2',
      }
    );
    expect(getLastDispatchedFlowAction(wrapper)).toMatchObject({
      statePointId: 'dense-state-2',
      payload: {
        statePointIds: ['dense-state-1', 'dense-state-2'],
      },
    });
  });

  it('renders action readiness and legal skill cooldown windows on the timeline', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actionReadinessTimeline: {
          actions: [
            {
              actionId: 'action-a',
              status: 'ready',
              executable: true,
              violationCodes: [],
              unresolvedCodes: [],
            },
            {
              actionId: 'action-b',
              status: 'blocked',
              executable: false,
              violationCodes: ['skill-cooldown-active'],
              unresolvedCodes: [],
            },
          ],
          cooldownWindows: [
            {
              windowId: 'action-a|cooldown-charge|0',
              actionId: 'action-a',
              actionName: '普通攻击',
              actorId: 'actor-a',
              chargeIndex: 0,
              startMs: 0,
              endMs: 1500,
              durationMs: 1500,
            },
          ],
        },
      }),
    });

    const blockedAction = wrapper.get(
      '[data-testid="workbench-timeline-action"][data-action-id="action-b"]'
    );
    expect(blockedAction.classes()).toContain('readiness-blocked');
    expect(blockedAction.attributes()).toMatchObject({
      'data-readiness-status': 'blocked',
      'data-readiness-executable': 'false',
    });

    const cooldownWindow = wrapper.get(
      '[data-testid="workbench-timeline-cooldown-window"]'
    );
    expect(cooldownWindow.attributes()).toMatchObject({
      'data-action-id': 'action-a',
      'data-charge-index': '0',
      'data-start-frame-index': '0',
      'data-end-frame-index': '90',
      'data-end-ms': '1500',
      'data-window-id': 'action-a|cooldown-charge|0',
    });
    expect(cooldownWindow.text()).toContain('普通攻击');
    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-action"][data-action-id="action-a"]'
        )
        .attributes('style')
    ).toContain('top: 61px');
    expect(cooldownWindow.attributes('style')).toContain('top: 109px');
    await cooldownWindow.trigger('click');
    expect(wrapper.emitted('select-action')?.at(-1)?.[0]).toEqual({
      actionId: 'action-a',
      mode: 'replace',
    });
    expect(wrapper.emitted('select-timeline-frame')?.at(-1)?.[0]).toEqual({
      frameIndex: 0,
      timeMs: 0,
      statePointId: '',
      source: 'timeline-cooldown-window',
    });
  });

  it('stacks overlapping cooldown and effect bars independently in one actor lane', () => {
    const firstEffect = createEffectInterval({
      intervalId: 'shared-runtime-interval',
      effectId: 'effect-a',
      effectName: '状态 A',
      startMs: 0,
      endMs: 2400,
      sourceActionId: 'action-a',
    });
    const secondEffect = createEffectInterval({
      intervalId: 'shared-runtime-interval',
      effectId: 'effect-b',
      effectName: '状态 B',
      startMs: 500,
      endMs: 2800,
      sourceActionId: 'action-c',
    });
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actions: [
          createAction({
            id: 'action-a',
            name: '星鸣技',
            actorId: 'actor-a',
            startMs: 0,
          }),
          createAction({
            id: 'action-c',
            name: '星结合击',
            actorId: 'actor-a',
            startMs: 1000,
          }),
        ],
        effectIntervals: [firstEffect, secondEffect],
        actionReadinessTimeline: {
          actions: [],
          cooldownWindows: [
            {
              windowId: 'action-a|cooldown-charge|0',
              actionId: 'action-a',
              actionName: '星鸣技',
              actorId: 'actor-a',
              startMs: 0,
              endMs: 24000,
              durationMs: 24000,
            },
            {
              windowId: 'action-c|cooldown-charge|0',
              actionId: 'action-c',
              actionName: '星结合击',
              actorId: 'actor-a',
              startMs: 1000,
              endMs: 25000,
              durationMs: 24000,
            },
          ],
        },
      }),
    });

    const cooldownWindows = wrapper.findAll(
      '[data-testid="workbench-timeline-cooldown-window"]'
    );
    expect(cooldownWindows).toHaveLength(2);
    expect(
      cooldownWindows.map(item => item.attributes('data-cooldown-slot'))
    ).toEqual(['0', '1']);
    expect(
      cooldownWindows.map(item =>
        readStyleNumber(item.attributes('style'), 'top')
      )
    ).toEqual([109, 128]);

    const effectIntervals = wrapper.findAll(
      '[data-testid="workbench-timeline-effect-interval"]'
    );
    expect(effectIntervals).toHaveLength(2);
    expect(
      effectIntervals.map(item => item.attributes('data-effect-slot'))
    ).toEqual(['0', '1']);
    expect(
      effectIntervals.map(item =>
        readStyleNumber(item.attributes('style'), 'top')
      )
    ).toEqual([8, 27]);
  });

  it('renders, selects, and creates persisted action relations', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        selectedActionIds: ['action-a', 'action-b'],
        selectedActionRelationId: 'relation-0001',
        actionRelations: [
          {
            id: 'relation-0001',
            kind: 'sequence',
            fromActionId: 'action-a',
            toActionId: 'action-b',
            sourceAnchor: 'end',
            targetAnchor: 'start',
            gapMs: 100,
          },
        ],
        actionEffectRelationGraph: {
          edges: [
            {
              edgeId: 'relation-0001',
              kind: 'sequence',
              status: 'satisfied',
              gapMs: 100,
              sourceEndpoint: {
                endpointKind: 'action',
                actionId: 'action-a',
                anchor: 'end',
              },
              targetEndpoint: {
                endpointKind: 'action',
                actionId: 'action-b',
                anchor: 'start',
              },
            },
          ],
        },
      }),
    });

    const relation = wrapper.get(
      '[data-testid="workbench-action-relation"][data-relation-id="relation-0001"]'
    );
    expect(
      wrapper.get('[data-testid="workbench-action-relation-layer"]').exists()
    ).toBe(true);
    expect(relation.element.parentElement.classList).toContain('selected');

    await relation.trigger('click');
    expect(wrapper.emitted('select-action-relation')?.at(-1)?.[0]).toEqual({
      relationId: 'relation-0001',
    });
    await relation.trigger('contextmenu', { clientX: 120, clientY: 80 });
    expect(
      wrapper.emitted('open-action-relation-context-menu')?.at(-1)?.[0]
    ).toMatchObject({
      relationId: 'relation-0001',
      x: 120,
      y: 80,
    });

    await wrapper
      .get('[data-testid="workbench-timeline-create-relations"]')
      .trigger('click');
    expect(wrapper.emitted('create-action-relations')).toHaveLength(1);
  });

  it('renders selectable actor and enemy effect intervals on dedicated rows', async () => {
    const actorInterval = createEffectInterval({
      intervalId: 'actor|actor-a|focus|interval-1',
      effectId: 'focus',
      effectName: '专注',
      sourceIdentity: {
        elementId: 101003207,
        pathId: '-4841411980842434486',
      },
      targetKind: 'actor',
      targetId: 'actor-a',
      targetName: '末音',
      startMs: 0,
      endMs: 2000,
      lifecycleEvents: [
        {
          eventId: 'focus-apply',
          type: 'EFFECT_APPLIED',
          operation: 'apply',
          timeMs: 0,
          stackBefore: 0,
          stackAfter: 1,
          stackChange: 1,
        },
        {
          eventId: 'focus-refresh',
          type: 'EFFECT_REFRESHED',
          operation: 'apply',
          timeMs: 1000,
          stackBefore: 1,
          stackAfter: 2,
          stackChange: 1,
        },
        {
          eventId: 'focus-expire',
          type: 'EFFECT_EXPIRED',
          operation: 'expire',
          timeMs: 2000,
          stackBefore: 2,
          stackAfter: 0,
          stackChange: -2,
        },
      ],
      selectionEventId: 'focus-expire',
      peakStacks: 2,
      maxStacks: 3,
    });
    const enemyInterval = createEffectInterval({
      intervalId: 'enemy|enemy-a|mark|interval-1',
      effectId: 'mark',
      effectName: '标记',
      targetKind: 'enemy',
      targetId: 'enemy-a',
      targetName: '训练假人',
      startMs: 500,
      endMs: 2500,
      startFrame: 30,
      endFrame: 150,
      lifecycleEvents: [
        { eventId: 'mark-apply', type: 'EFFECT_APPLIED', timeMs: 500 },
        { eventId: 'mark-remove', type: 'EFFECT_REMOVED', timeMs: 2500 },
      ],
      selectionEventId: 'mark-remove',
      confidence: 'medium',
      trackingStatus: 'unapplied',
      sourceStatus: 'generated-from-azpr-action-status-catalog',
    });
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        enemy: { id: 'enemy-a', name: '训练假人' },
        effectIntervals: [actorInterval, enemyInterval],
        selectedEffectIntervalId: actorInterval.intervalId,
      }),
    });

    const timeline = wrapper.get(
      '[data-testid="workbench-timeline-grid-preview"]'
    );
    expect(timeline.attributes()).toMatchObject({
      'data-effect-interval-count': '2',
      'data-selected-effect-interval-id': actorInterval.intervalId,
    });
    const intervals = wrapper.findAll(
      '[data-testid="workbench-timeline-effect-interval"]'
    );
    expect(intervals).toHaveLength(2);
    expect(intervals[0].classes()).toContain('selected');
    expect(intervals[0].attributes()).toMatchObject({
      'data-effect-id': 'focus',
      'data-target-kind': 'actor',
      'data-target-id': 'actor-a',
      'data-source-element-id': '101003207',
      'data-lifecycle-event-count': '3',
      'data-initial-stacks': '1',
      'data-final-stacks': '0',
      'data-peak-stacks': '2',
      'data-max-stacks': '3',
    });
    expect(
      wrapper.findAll('[data-testid="workbench-timeline-row"]')
    ).toHaveLength(11);
    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-row"][data-lane-id="enemy-events"]'
        )
        .find('[data-testid="workbench-timeline-effect-interval"]')
        .attributes('data-effect-id')
    ).toBe('mark');
    expect(intervals[1].attributes()).toMatchObject({
      'data-start-frame-index': '30',
      'data-end-frame-index': '150',
      'data-confidence': 'medium',
      'data-tracking-status': 'unapplied',
      'data-source-status': 'generated-from-azpr-action-status-catalog',
      'data-applied-to-calculators': 'false',
    });
    expect(intervals[1].text()).toContain('未应用');
    expect(wrapper.text()).toContain('训练假人');
    expect(wrapper.findAll('.effect-lifecycle-marker')).toHaveLength(3);
    expect(
      intervals[0]
        .findAll('[data-testid="workbench-effect-lifecycle-marker"]')
        .map(marker => marker.attributes())
    ).toEqual([
      expect.objectContaining({
        'data-effect-event-id': 'focus-refresh',
        'data-effect-operation': 'apply',
        'data-before-stacks': '1',
        'data-after-stacks': '2',
        'data-time-ms': '1000',
        'data-cn-tooltip': '专注 · 刷新 · 1 -> 2 层 · 60F',
      }),
      expect.objectContaining({
        'data-effect-event-id': 'focus-expire',
        'data-effect-operation': 'expire',
        'data-before-stacks': '2',
        'data-after-stacks': '0',
        'data-time-ms': '2000',
        'data-cn-tooltip': '专注 · 到期 · 2 -> 0 层 · 120F',
      }),
    ]);

    await intervals[1].trigger('click');
    expect(wrapper.emitted('select-effect-interval')?.at(-1)?.[0]).toEqual({
      intervalId: enemyInterval.intervalId,
      eventId: 'mark-remove',
      actionId: 'action-a',
      timeMs: 2500,
    });
  });

  it('draws and selects trigger and consume relations on effect lifecycle nodes', async () => {
    const effectInterval = createEffectInterval({
      instanceKey: 'actor|actor-a|focus',
      effectId: 'focus',
      effectName: '专注',
      startMs: 250,
      endMs: 1250,
      lifecycleEventIds: ['focus-apply', 'focus-remove'],
      lifecycleEvents: [
        { eventId: 'focus-apply', type: 'EFFECT_APPLIED', timeMs: 250 },
        { eventId: 'focus-remove', type: 'EFFECT_REMOVED', timeMs: 1250 },
      ],
    });
    const graph = {
      summary: { edgeCount: 2 },
      edges: [
        createEffectRelation({
          edgeId: 'effect-relation:apply-focus',
          kind: 'effect-trigger',
          sourceEndpoint: {
            endpointKind: 'action',
            actionId: 'action-a',
            anchor: 'start',
          },
          targetEndpoint: {
            endpointKind: 'effect',
            instanceKey: effectInterval.instanceKey,
          },
          runtimeEventId: 'focus-apply',
          targetTimeMs: 250,
        }),
        createEffectRelation({
          edgeId: 'effect-relation:remove-focus',
          kind: 'effect-consume',
          sourceEndpoint: {
            endpointKind: 'effect',
            instanceKey: effectInterval.instanceKey,
          },
          targetEndpoint: {
            endpointKind: 'action',
            actionId: 'action-b',
            anchor: 'start',
          },
          runtimeEventId: 'focus-remove',
          targetTimeMs: 1250,
        }),
      ],
    };
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        effectIntervals: [effectInterval],
        actionEffectRelationGraph: graph,
        selectedActionEffectRelationId: 'effect-relation:remove-focus',
      }),
    });

    const relations = wrapper.findAll(
      '[data-testid="workbench-action-relation"]'
    );
    expect(relations).toHaveLength(2);
    expect(
      relations.map(relation => relation.attributes('data-relation-kind'))
    ).toEqual(['effect-trigger', 'effect-consume']);
    expect(relations[1].element.parentElement.classList).toContain('selected');

    await relations[0].trigger('click');
    expect(wrapper.emitted('select-action-effect-relation')?.at(-1)?.[0]).toBe(
      'effect-relation:apply-focus'
    );
    await relations[0].trigger('contextmenu', { clientX: 120, clientY: 80 });
    expect(
      wrapper.emitted('open-action-relation-context-menu')
    ).toBeUndefined();
  });

  it('renders the fixed three-actor topology and eight full-length state curves', () => {
    const actors = [
      { id: 'actor-a', name: '末音', initialSp: 0.1 },
      { id: 'actor-b', name: '寒悠悠', initialSp: 0.2 },
      { id: 'actor-c', name: '芃芃', initialSp: 0.3 },
    ];
    const actorGroups = actors.map((actor, index) => ({
      actorId: actor.id,
      actionLane: { laneId: actor.id },
      kiboLane: {
        laneId: `kibo-team-slot-${index + 1}`,
        kiboId: index === 0 ? 500001 : null,
      },
      energyCurve: { laneId: `energy-${actor.id}`, actorId: actor.id },
      kiboEnergyCurve: {
        laneId: `kibo-energy-team-slot-${index + 1}`,
        slotId: `team-slot-${index + 1}`,
        actorId: actor.id,
        kiboId: index === 0 ? 500001 : null,
      },
    }));
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actors,
        enemy: {
          id: 'enemy-a',
          name: '训练假人',
          stats: { maxHp: 1000, maxToughness: 100 },
        },
        kibos: [{ id: 500001, name: '测试奇波' }],
        timelineTopology: {
          actorGroups,
          enemyGroup: {
            eventLane: { laneId: 'enemy-events' },
            hpCurve: { laneId: 'enemy-hp-curve' },
            toughnessCurve: { laneId: 'enemy-toughness-curve' },
          },
        },
      }),
    });

    expect(wrapper.findAll('[data-lane-kind="actor-action"]')).toHaveLength(6);
    expect(wrapper.findAll('[data-lane-kind="actor-kibo"]')).toHaveLength(6);
    expect(
      wrapper.findAll('[data-lane-kind="actor-energy-curve"]')
    ).toHaveLength(6);
    expect(
      wrapper.findAll('[data-lane-kind="kibo-energy-curve"]')
    ).toHaveLength(6);
    expect(wrapper.findAll('[data-lane-kind="enemy-event"]')).toHaveLength(2);
    expect(
      wrapper.findAll('[data-testid="workbench-timeline-state-curve"]')
    ).toHaveLength(8);
    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-lane-label"][data-lane-id="kibo-team-slot-1"]'
        )
        .text()
    ).toContain('测试奇波');
    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-row"][data-lane-id="energy-actor-c"]'
        )
        .attributes('data-editable')
    ).toBe('false');
    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-row"][data-lane-id="kibo-energy-team-slot-1"] [data-testid="workbench-timeline-state-curve-line"]'
        )
        .attributes('points')
    ).toBe('0,100 100,100');
  });

  it('edits independent actor and configured kibo initial energy without selecting the lane', async () => {
    const actors = [
      {
        id: 'actor-a',
        characterId: 109001,
        name: '末音',
        initialSp: 0,
        stats: { maxSp: 100 },
      },
      {
        id: 'actor-b',
        characterId: 101003,
        name: '寒悠悠',
        initialSp: 5.75,
        stats: { maxSp: 100 },
      },
      {
        id: 'actor-c',
        characterId: 101007,
        name: '芃芃',
        initialSp: 100,
        stats: { maxSp: 100 },
      },
    ];
    const actorGroups = actors.map((actor, index) => ({
      actorId: actor.id,
      actionLane: { laneId: actor.id },
      kiboLane: {
        laneId: `kibo-team-slot-${index + 1}`,
        kiboId: index === 0 ? 500001 : index === 2 ? 500003 : null,
      },
      energyCurve: { laneId: `energy-${actor.id}`, actorId: actor.id },
      kiboEnergyCurve: {
        laneId: `kibo-energy-team-slot-${index + 1}`,
        slotId: `team-slot-${index + 1}`,
        actorId: actor.id,
        kiboId: index === 0 ? 500001 : index === 2 ? 500003 : null,
      },
    }));
    const actorCurve = (actor, initialValue) => ({
      actorId: actor.id,
      stateMetric: { initialValue, currentValue: initialValue, maxValue: 100 },
      points: [],
    });
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actors,
        characters: actors.map(actor => ({
          id: actor.characterId,
          name: actor.name,
        })),
        kibos: [
          { id: 500001, name: '测试奇波一' },
          { id: 500003, name: '测试奇波三' },
        ],
        timelineTopology: {
          actorGroups,
          enemyGroup: {
            eventLane: { laneId: 'enemy-events' },
            hpCurve: { laneId: 'enemy-hp-curve' },
            toughnessCurve: { laneId: 'enemy-toughness-curve' },
          },
        },
        runtimeStateCurves: {
          enemy: {
            stateMetrics: {
              hp: { initialValue: 1000, currentValue: 1000, maxValue: 1000 },
              toughness: {
                initialValue: 100,
                currentValue: 100,
                maxValue: 100,
              },
            },
            points: [],
          },
          resources: {
            curvesByActor: [
              actorCurve(actors[0], 0),
              actorCurve(actors[1], 5.75),
              actorCurve(actors[2], 100),
            ],
            curvesByKibo: [
              {
                slotId: 'team-slot-1',
                actorId: 'actor-a',
                kiboId: 500001,
                stateMetric: {
                  initialValue: 50,
                  currentValue: 50,
                  maxValue: 100,
                },
                points: [],
              },
              {
                slotId: 'team-slot-2',
                actorId: 'actor-b',
                kiboId: null,
                stateMetric: {
                  initialValue: 0,
                  currentValue: 0,
                  maxValue: 100,
                },
                points: [],
              },
              {
                slotId: 'team-slot-3',
                actorId: 'actor-c',
                kiboId: 500003,
                stateMetric: {
                  initialValue: 25,
                  currentValue: 25,
                  maxValue: 100,
                },
                points: [],
              },
            ],
          },
        },
        initialEnergyEditing: true,
      }),
    });

    const inputs = wrapper.findAll(
      '[data-testid="workbench-timeline-initial-energy-input"]'
    );
    expect(inputs).toHaveLength(5);
    const firstActor = wrapper.get(
      '[data-testid="workbench-timeline-initial-energy-input"][data-character-id="109001"]'
    );
    const secondActor = wrapper.get(
      '[data-testid="workbench-timeline-initial-energy-input"][data-character-id="101003"]'
    );
    const thirdActor = wrapper.get(
      '[data-testid="workbench-timeline-initial-energy-input"][data-character-id="101007"]'
    );
    const kibo = wrapper.get(
      '[data-testid="workbench-timeline-initial-energy-input"][data-owner-kind="kibo"][data-team-slot-id="team-slot-1"]'
    );
    const thirdSlotKibo = wrapper.get(
      '[data-testid="workbench-timeline-initial-energy-input"][data-owner-kind="kibo"][data-team-slot-id="team-slot-3"]'
    );
    expect(firstActor.element.value).toBe('0');
    expect(secondActor.element.value).toBe('5.75');
    expect(thirdActor.element.value).toBe('100');
    expect(kibo.element.value).toBe('50');
    expect(thirdSlotKibo.element.value).toBe('25');
    expect(kibo.attributes()).toMatchObject({
      type: 'number',
      min: '0',
      max: '100',
      step: '0.01',
    });
    const unconfiguredKiboLane = wrapper.get(
      '[data-testid="workbench-timeline-lane-label"][data-lane-id="kibo-energy-team-slot-2"]'
    );
    expect(unconfiguredKiboLane.text()).toContain('槽位 2 · 0 / 1');
    expect(
      unconfiguredKiboLane
        .find('[data-testid="workbench-timeline-initial-energy-input"]')
        .exists()
    ).toBe(false);

    await secondActor.trigger('click');
    await secondActor.setValue('150');
    await secondActor.trigger('blur');
    expect(wrapper.emitted('select-identity')).toBeUndefined();
    expect(wrapper.emitted('update-initial-energy')?.at(-1)?.[0]).toMatchObject(
      {
        ownerKind: 'actor',
        actorId: 'actor-b',
        characterId: 101003,
        currentValue: 100,
        maxValue: 100,
      }
    );

    await thirdActor.setValue('-5');
    await thirdActor.trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('update-initial-energy')?.at(-1)?.[0]).toMatchObject(
      {
        ownerKind: 'actor',
        actorId: 'actor-c',
        currentValue: 0,
      }
    );
    await kibo.setValue('');
    await kibo.trigger('keydown', { key: 'Escape' });
    expect(kibo.element.value).toBe('50');
    await kibo.setValue('42.25');
    await kibo.trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('update-initial-energy')?.at(-1)?.[0]).toMatchObject(
      {
        ownerKind: 'kibo',
        actorId: 'actor-a',
        slotId: 'team-slot-1',
        kiboId: 500001,
        currentValue: 42.25,
        maxValue: 100,
      }
    );
    expect(thirdSlotKibo.element.value).toBe('25');
    expect(wrapper.emitted('select-timeline-frame')).toBeUndefined();
    expect(
      readStyleNumber(unconfiguredKiboLane.attributes('style'), 'height')
    ).toBe(44);
  });

  it('renders involved team marks as compact curves on the shared timeline', async () => {
    const initialState = [
      [150, 'fire', '火', 0],
      [850, 'water', '水', 0],
      [350, 'ice', '冰', 0],
      [750, 'wind', '风', 2],
      [550, 'wood', '木', 0],
      [650, 'earth', '地', 0],
      [250, 'thunder', '雷', 0],
      [950, 'light', '光', 0],
      [450, 'dark', '暗', 0],
    ].map(([markId, profileKey, elementName, currentValue]) => ({
      markId,
      profileKey,
      elementName,
      currentValue,
      maxValue: 5,
      valueUnit: 'mark-stacks',
    }));
    const tuningMarkCurveProjection = projectVerifiedTuningMarkCurves({
      durationMs: 30_000,
      tuningMarkRuntime: {
        initialState,
        events: [
          {
            eventIdentity: 'fire-acquire',
            kind: 'acquire',
            markId: 150,
            actionId: 'action-a',
            timeMs: 1_000,
            frameIndex: 60,
            before: 0,
            after: 1,
            sourceIdentity: { path: 'Battle/fire' },
          },
          {
            eventIdentity: 'wind-consume',
            kind: 'consume',
            markId: 750,
            actionId: 'action-b',
            timeMs: 2_000,
            frameIndex: 120,
            before: 2,
            after: 0,
            sourceIdentity: { path: 'Battle/wind' },
          },
        ],
      },
    });
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        durationMs: 30_000,
        tuningMarkCurveProjection,
      }),
    });

    expect(
      wrapper
        .get('[data-testid="workbench-timeline-grid-preview"]')
        .attributes('data-tuning-mark-track-count')
    ).toBe('2');
    expect(
      wrapper.findAll('[data-lane-kind="tuning-mark-curve"]')
    ).toHaveLength(4);
    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-row"][data-lane-id="tuning-mark-150"] [data-testid="workbench-timeline-state-curve-line"]'
        )
        .attributes('points')
    ).toBe('0,100 3.3333333333333335,100 3.3333333333333335,80 100,80');

    const fireNode = wrapper.get(
      '[data-testid="workbench-timeline-row"][data-lane-id="tuning-mark-150"] [data-testid="workbench-timeline-state-curve-node"]'
    );
    expect(fireNode.attributes()).toMatchObject({
      'data-action-id': 'action-a',
      'data-mark-id': '150',
      'data-event-kinds': 'acquire',
      'data-frame-index': '60',
    });
    await fireNode.trigger('click');
    expect(wrapper.emitted('select-action')?.at(-1)?.[0]).toEqual({
      actionId: 'action-a',
      mode: 'replace',
    });
    expect(wrapper.emitted('select-timeline-frame')?.at(-1)?.[0]).toMatchObject(
      {
        frameIndex: 60,
        source: 'timeline-tuning-mark-curve',
      }
    );
  });

  it('keeps the shared tuning-mark group before actor lanes with mirrored lane order', () => {
    const tuningMarkCurveProjection = projectVerifiedTuningMarkCurves({
      durationMs: 120_000,
      tuningMarkRuntime: {
        initialState: [
          {
            markId: 150,
            profileKey: 'fire',
            elementName: '火',
            currentValue: 1,
            maxValue: 5,
            valueUnit: 'mark-stacks',
          },
          {
            markId: 750,
            profileKey: 'wind',
            elementName: '风',
            currentValue: 2,
            maxValue: 5,
            valueUnit: 'mark-stacks',
          },
        ],
        events: [],
      },
    });
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        durationMs: 120_000,
        tuningMarkCurveProjection,
      }),
    });

    const labelIds = wrapper
      .findAll('[data-testid="workbench-timeline-lane-label"]')
      .map(label => label.attributes('data-lane-id'));
    const rowIds = wrapper
      .findAll('[data-testid="workbench-timeline-row"]')
      .map(row => row.attributes('data-lane-id'));
    expect(labelIds).toEqual(rowIds);
    expect(labelIds.slice(0, 2)).toEqual([
      'tuning-mark-150',
      'tuning-mark-750',
    ]);
    expect(labelIds.indexOf('tuning-mark-750')).toBeLessThan(
      labelIds.indexOf('actor-a')
    );

    const labelClearance = wrapper.get(
      '[data-testid="workbench-timeline-label-scrollbar-clearance"]'
    );
    const trackClearance = wrapper.get(
      '[data-testid="workbench-timeline-track-scrollbar-clearance"]'
    );
    expect(labelClearance.attributes('aria-hidden')).toBe('true');
    expect(trackClearance.attributes('aria-hidden')).toBe('true');
    expect(labelClearance.attributes('data-lane-id')).toBeUndefined();
    expect(trackClearance.attributes('data-lane-id')).toBeUndefined();
  });

  it('places the empty tuning-mark placeholder above actors and omits scrollbar clearance in exports', () => {
    const tuningMarkCurveProjection = {
      status: 'verified-tuning-mark-curves-ready',
      tracks: [],
      visibleTracks: [],
      summary: { profileCount: 0, visibleTrackCount: 0 },
      applied: true,
    };
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        durationMs: 120_000,
        tuningMarkCurveProjection,
        exportMode: true,
      }),
    });

    const labelIds = wrapper
      .findAll('[data-testid="workbench-timeline-lane-label"]')
      .map(label => label.attributes('data-lane-id'));
    const rowIds = wrapper
      .findAll('[data-testid="workbench-timeline-row"]')
      .map(row => row.attributes('data-lane-id'));
    expect(labelIds).toEqual(rowIds);
    expect(labelIds[0]).toBe('tuning-mark-empty');
    expect(labelIds.indexOf('tuning-mark-empty')).toBeLessThan(
      labelIds.indexOf('actor-a')
    );
    expect(
      wrapper.get('[data-testid="workbench-timeline-grid-preview"]').classes()
    ).toContain('timeline-export-mode');
    expect(
      wrapper
        .find('[data-testid="workbench-timeline-label-scrollbar-clearance"]')
        .exists()
    ).toBe(false);
    expect(
      wrapper
        .find('[data-testid="workbench-timeline-track-scrollbar-clearance"]')
        .exists()
    ).toBe(false);
  });

  it('edits a scenario-configurable special resource without selecting or scrubbing the lane', async () => {
    const runtimeStateCurves = createRuntimeTimelineStateCurves();
    runtimeStateCurves.resources.curvesBySpecialResource = [
      {
        trackKey: 'specialResource:actor-a:103002047',
        actorId: 'actor-a',
        characterId: 103002,
        resourceIdentity: 'actor:103002:element:103002047',
        resourceName: '子弹',
        elementId: 103002047,
        initialValue: 0,
        currentValue: 6,
        maxValue: 12,
        inputStep: 1,
        scenarioConfigurable: true,
        stateMetric: { initialValue: 0, currentValue: 6, maxValue: 12 },
        points: [
          {
            sourceDeltaId: 'ruby-bullet-gain',
            actionId: 'action-a',
            actorId: 'actor-a',
            trackKey: 'specialResource:actor-a:103002047',
            timeMs: 1000,
            frameIndex: 60,
            beforeValue: 0,
            afterValue: 6,
            delta: 6,
            operation: 'gain',
            semantic: true,
          },
        ],
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        runtimeStateCurves,
        initialEnergyEditing: true,
      }),
    });

    const labels = wrapper.findAll(
      '[data-testid="workbench-timeline-lane-label"][data-lane-kind="actor-special-resource-curve"]'
    );
    expect(labels).toHaveLength(1);
    expect(labels[0].attributes('data-actor-id')).toBe('actor-a');
    expect(labels[0].text()).toContain('子弹');
    const input = labels[0].get(
      '[data-testid="workbench-timeline-initial-special-resource-input"]'
    );
    expect(input.attributes()).toMatchObject({
      type: 'number',
      min: '0',
      max: '12',
      step: '1',
      'data-owner-kind': 'special-resource',
      'data-resource-identity': 'actor:103002:element:103002047',
    });
    expect(input.element.value).toBe('0');
    expect(
      wrapper
        .find(
          '[data-testid="workbench-timeline-lane-label"][data-lane-kind="actor-special-resource-curve"][data-actor-id="actor-b"]'
        )
        .exists()
    ).toBe(false);

    const node = wrapper.get(
      '[data-testid="workbench-timeline-row"][data-lane-id="special-resource-actor-a-103002047"] [data-testid="workbench-timeline-state-curve-node"]'
    );
    expect(node.attributes()).toMatchObject({
      'data-action-id': 'action-a',
      'data-frame-index': '60',
      'data-event-kinds': 'gain',
    });
    expect(node.attributes('data-cn-tooltip')).toContain('子弹 获取');
    await node.trigger('click');
    expect(wrapper.emitted('select-action')?.at(-1)?.[0]).toEqual({
      actionId: 'action-a',
      mode: 'replace',
    });
    expect(wrapper.emitted('select-timeline-frame')?.at(-1)?.[0]).toMatchObject(
      {
        frameIndex: 60,
        source: 'timeline-special-resource-curve',
      }
    );

    const emittedBeforeEdit =
      wrapper.emitted('update-initial-energy')?.length ?? 0;
    await input.trigger('click');
    await input.setValue('6');
    await input.trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('select-identity')).toBeUndefined();
    expect(wrapper.emitted('select-timeline-frame')).toHaveLength(1);
    expect(wrapper.emitted('update-initial-energy')?.at(-1)?.[0]).toMatchObject(
      {
        ownerKind: 'special-resource',
        actorId: 'actor-a',
        characterId: 103002,
        resourceIdentity: 'actor:103002:element:103002047',
        resourceName: '子弹',
        currentValue: 6,
        maxValue: 12,
        inputStep: 1,
      }
    );
    expect(wrapper.emitted('update-initial-energy')).toHaveLength(
      emittedBeforeEdit + 1
    );

    await input.setValue('6.5');
    await input.trigger('blur');
    expect(wrapper.emitted('update-initial-energy')).toHaveLength(
      emittedBeforeEdit + 1
    );
    expect(input.element.value).toBe('0');

    await input.setValue('20');
    await input.trigger('blur');
    expect(wrapper.emitted('update-initial-energy')?.at(-1)?.[0]).toMatchObject(
      {
        ownerKind: 'special-resource',
        currentValue: 12,
      }
    );
  });

  it('keeps non-configurable special resource lanes read-only', () => {
    const runtimeStateCurves = createRuntimeTimelineStateCurves();
    runtimeStateCurves.resources.curvesBySpecialResource = [
      {
        trackKey: 'specialResource:actor-a:101010115',
        actorId: 'actor-a',
        characterId: 101010,
        resourceIdentity: 'actor:101010:element:101010115',
        resourceName: '缘结值',
        elementId: 101010115,
        initialValue: 24,
        currentValue: 24,
        maxValue: 100,
        inputStep: 1,
        scenarioConfigurable: false,
        stateMetric: { initialValue: 24, currentValue: 24, maxValue: 100 },
        points: [],
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        runtimeStateCurves,
        initialEnergyEditing: true,
      }),
    });

    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-lane-label"][data-lane-kind="actor-special-resource-curve"]'
        )
        .text()
    ).toContain('24 / 100');
    expect(
      wrapper
        .find(
          '[data-testid="workbench-timeline-initial-special-resource-input"]'
        )
        .exists()
    ).toBe(false);
  });

  it('renders controlled actor intervals and follows the exact-frame cursor state', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        cursorFrameIndex: 59,
        controlledActorTimeline: {
          initialActor: { actorId: 'actor-a', actorName: '末音' },
          finalActor: { actorId: 'actor-b', actorName: '寒悠悠' },
          transitions: [
            {
              transitionId: 'controlled-actor-transition-switch-b',
              actionId: 'switch-b',
              timeMs: 1000,
              frameIndex: 60,
              applied: true,
            },
          ],
          intervals: [
            {
              intervalId: 'controlled-actor-interval-a',
              actorId: 'actor-a',
              actor: { actorId: 'actor-a', actorName: '末音' },
              startMs: 0,
              endMs: 1000,
              startFrameIndex: 0,
              endFrameIndex: 60,
            },
            {
              intervalId: 'controlled-actor-interval-b',
              actorId: 'actor-b',
              actor: { actorId: 'actor-b', actorName: '寒悠悠' },
              startMs: 1000,
              endMs: 3000,
              startFrameIndex: 60,
              endFrameIndex: 180,
            },
          ],
        },
      }),
    });

    expect(
      wrapper.findAll('[data-testid="workbench-controlled-actor-interval"]')
    ).toHaveLength(2);
    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-lane-label"][data-lane-id="actor-a"]'
        )
        .attributes('data-controlled-actor')
    ).toBe('true');
    expect(
      wrapper.get('[data-testid="workbench-controlled-actor-readout"]').text()
    ).toContain('末音');

    await wrapper.setProps({ cursorFrameIndex: 60 });
    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-lane-label"][data-lane-id="actor-b"]'
        )
        .attributes('data-controlled-actor')
    ).toBe('true');
    expect(
      wrapper.get('[data-testid="workbench-controlled-actor-readout"]').text()
    ).toContain('寒悠悠');
  });

  it('renders character identity on actor lanes and opens the matching inspector', async () => {
    const actors = [
      {
        id: 'actor-a',
        characterId: 109001,
        name: '末音',
        role: '主输出',
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actors,
        characters: [
          {
            id: 109001,
            name: '末音',
            position: { name: '星运者' },
            element: { name: '光', color: '#f4c85a' },
          },
        ],
        activeActorCharacterId: 109001,
        timelineTopology: {
          actorGroups: [
            {
              actorId: 'actor-a',
              actionLane: { laneId: 'actor-a' },
              kiboLane: {
                laneId: 'kibo-team-slot-1',
                kiboId: 500001,
              },
              energyCurve: {
                laneId: 'energy-actor-a',
                actorId: 'actor-a',
              },
              kiboEnergyCurve: {
                laneId: 'kibo-energy-team-slot-1',
                slotId: 'team-slot-1',
                actorId: 'actor-a',
                kiboId: 500001,
              },
            },
          ],
          enemyGroup: {
            eventLane: { laneId: 'enemy-events' },
            hpCurve: { laneId: 'enemy-hp-curve' },
            toughnessCurve: { laneId: 'enemy-toughness-curve' },
          },
        },
        kibos: [{ id: 500001, name: '测试奇波' }],
      }),
    });

    const identity = wrapper.get(
      '[data-testid="workbench-timeline-lane-label"][data-lane-kind="actor-action"]'
    );
    expect(identity.classes()).toContain('active');
    expect(identity.attributes('data-character-id')).toBe('109001');
    expect(identity.text()).toContain('末音');
    expect(identity.text()).toContain('星运者 · 光');
    expect(identity.get('img').attributes('src')).toBe(
      '/assets/characters/109001.png'
    );

    const avatarButton = identity.get(
      '[data-testid="workbench-direct-character-picker"]'
    );
    await avatarButton.trigger('click');
    expect(wrapper.emitted('open-loadout-picker')?.at(-1)?.[0]).toMatchObject({
      kind: 'character',
      actorId: 'actor-a',
      characterId: 109001,
      slotId: 'team-slot-1',
      selectedId: 109001,
    });
    expect(
      identity.findAll('[data-testid="workbench-direct-loadout-slot"]')
    ).toHaveLength(6);
    expect(
      identity
        .findAll('[data-testid="workbench-direct-loadout-slot"]')
        .map(slot => slot.attributes('data-loadout-slot'))
    ).toEqual(['weapon', 'top', 'bottom', 'earring', 'ring', 'soulessenceId']);
    expect(readStyleNumber(identity.attributes('style'), 'height')).toBe(164);
    expect(
      readStyleNumber(
        wrapper
          .get(
            '[data-testid="workbench-timeline-row"][data-lane-id="energy-actor-a"]'
          )
          .attributes('style'),
        'height'
      )
    ).toBe(44);

    await identity.get('.lane-identity-command').trigger('click');
    expect(wrapper.emitted('select-identity')?.at(-1)?.[0]).toEqual({
      kind: 'actor',
      actorId: 'actor-a',
      characterId: 109001,
      enemyId: '',
      kiboId: '',
      label: '末音',
    });

    await wrapper
      .get(
        '[data-testid="workbench-timeline-lane-label"][data-lane-id="kibo-team-slot-1"] [data-testid="workbench-direct-kibo-picker"]'
      )
      .trigger('click');
    expect(wrapper.emitted('open-loadout-picker')?.at(-1)?.[0]).toMatchObject({
      kind: 'kibo',
      actorId: 'actor-a',
      characterId: 109001,
      selectedId: 500001,
    });
    expect(
      wrapper
        .get('[data-testid="workbench-direct-kibo-picker"]')
        .attributes('data-selected-id')
    ).toBe('500001');

    await wrapper
      .get(
        '[data-testid="workbench-timeline-lane-label"][data-lane-id="kibo-energy-team-slot-1"]'
      )
      .trigger('click');
    expect(wrapper.emitted('select-identity')?.at(-1)?.[0]).toEqual({
      kind: 'actor',
      actorId: 'actor-a',
      characterId: 109001,
      enemyId: '',
      kiboId: 500001,
      label: '测试奇波',
    });
  });

  it('routes kibo events to their associated lane and quick insert target', async () => {
    const actors = [
      { id: 'actor-a', name: '末音' },
      { id: 'actor-b', name: '寒悠悠' },
      { id: 'actor-c', name: '芃芃' },
    ];
    const actorGroups = actors.map((actor, index) => ({
      actorId: actor.id,
      actionLane: { laneId: actor.id },
      kiboLane: { laneId: `kibo-team-slot-${index + 1}` },
      energyCurve: { laneId: `energy-${actor.id}`, actorId: actor.id },
    }));
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actors,
        actions: [
          {
            id: 'kibo-action-1',
            type: 'kiboEvent',
            actorId: 'actor-b',
            name: '奇波事件',
            startMs: 1000,
            durationMs: 600,
            eventType: 'activation',
          },
        ],
        timelineEntryCatalog: [
          {
            type: 'kiboEvent',
            eventType: 'activation',
            label: '奇波事件',
          },
        ],
        timelineEntryDefaultActorId: 'actor-c',
        timelineTopology: {
          actorGroups,
          enemyGroup: {
            eventLane: { laneId: 'enemy-events' },
            hpCurve: { laneId: 'enemy-hp-curve' },
            toughnessCurve: { laneId: 'enemy-toughness-curve' },
          },
        },
      }),
    });

    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-action"][data-action-id="kibo-action-1"]'
        )
        .attributes('data-lane-id')
    ).toBe('kibo-team-slot-2');
    expect(
      Number(
        wrapper
          .get(
            '[data-testid="workbench-timeline-row"][data-lane-id="kibo-team-slot-2"]'
          )
          .attributes('style')
          .match(/height:\s*(\d+)px/u)?.[1]
      )
    ).toBeGreaterThan(36);

    await wrapper
      .get(
        '[data-testid="workbench-timeline-entry-source"][data-entry-type="kiboEvent"]'
      )
      .trigger('click');
    expect(wrapper.emitted('insert-timeline-entry')?.at(-1)?.[0]).toMatchObject(
      {
        entry: { type: 'kiboEvent', eventType: 'activation' },
        laneId: 'kibo-team-slot-3',
        laneKind: 'actor-kibo',
        actorId: 'actor-c',
        startMs: 0,
      }
    );
  });

  it('draws independent runtime step curves on the shared timeline coordinate', async () => {
    const actors = [
      { id: 'actor-a', name: '末音', initialSp: 0, stats: { maxSp: 1 } },
      { id: 'actor-b', name: '寒悠悠', initialSp: 0, stats: { maxSp: 1 } },
      { id: 'actor-c', name: '芃芃', initialSp: 0, stats: { maxSp: 1 } },
    ];
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        actors,
        durationMs: 3000,
        enemy: {
          id: 'enemy-a',
          name: '训练假人',
          stats: { maxHp: 1000, maxToughness: 100 },
        },
        runtimeStateCurves: createRuntimeTimelineStateCurves(),
      }),
    });

    const curve = laneId =>
      wrapper.get(
        `[data-testid="workbench-timeline-row"][data-lane-id="${laneId}"] [data-testid="workbench-timeline-state-curve"]`
      );
    const semanticNodes = laneId =>
      curve(laneId).findAll(
        '[data-testid="workbench-timeline-state-curve-node"]'
      );

    expect(curve('energy-actor-a').attributes('data-point-count')).toBe('0');
    expect(curve('energy-actor-b').attributes()).toMatchObject({
      'data-initial-value': '0',
      'data-current-value': '0.5',
      'data-point-count': '1',
    });
    expect(semanticNodes('energy-actor-b')[0].attributes()).toMatchObject({
      'data-action-id': 'action-b',
      'data-time-ms': '1000',
      'data-frame-index': '60',
      'data-current-value': '0.5',
    });
    expect(
      curve('energy-actor-b')
        .get('[data-testid="workbench-timeline-state-curve-line"]')
        .attributes('points')
    ).toBe('0,100 33.33333333333333,100 33.33333333333333,50 100,50');
    expect(semanticNodes('enemy-hp-curve')[0].attributes()).toMatchObject({
      'data-action-id': 'action-a',
      'data-time-ms': '1200',
      'data-current-value': '900',
    });
    expect(
      semanticNodes('enemy-toughness-curve')[0].attributes()
    ).toMatchObject({
      'data-action-id': 'action-a',
      'data-time-ms': '1800',
      'data-current-value': '80',
    });

    const movedRuntimeStateCurves = createRuntimeTimelineStateCurves();
    movedRuntimeStateCurves.resources.curvesByActor[1].points[0].timeMs = 1500;
    movedRuntimeStateCurves.resources.curvesByActor[1].points[0].frameIndex = 90;
    movedRuntimeStateCurves.resources.curvesByActor[1].points.push({
      ...movedRuntimeStateCurves.resources.curvesByActor[1].points[0],
      sourceDeltaId: 'energy-copy',
      actionId: 'action-c',
      timeMs: 2400,
      frameIndex: 144,
      energyDelta: -0.25,
      stateSnapshot: {
        after: { selfEnergy: { currentValue: 0.25 } },
      },
    });
    await wrapper.setProps({ runtimeStateCurves: movedRuntimeStateCurves });
    expect(semanticNodes('energy-actor-b')).toHaveLength(2);
    expect(
      semanticNodes('energy-actor-b').map(point =>
        point.attributes('data-time-ms')
      )
    ).toEqual(['1500', '2400']);

    movedRuntimeStateCurves.resources.curvesByActor[1].points = [];
    movedRuntimeStateCurves.resources.curvesByActor[1].stateMetric.currentValue = 0;
    await wrapper.setProps({
      runtimeStateCurves: JSON.parse(JSON.stringify(movedRuntimeStateCurves)),
    });
    expect(semanticNodes('energy-actor-b')).toHaveLength(0);
    expect(
      curve('energy-actor-b')
        .get('[data-testid="workbench-timeline-state-curve-line"]')
        .attributes('points')
    ).toBe('0,100 100,100');
  });

  it('keeps 30 second auto recovery ticks out of the visible node count', () => {
    const runtimeStateCurves = createRuntimeTimelineStateCurves();
    runtimeStateCurves.resources.curvesByActor[0] = {
      actorId: 'actor-a',
      stateMetric: { initialValue: 0, currentValue: 6, maxValue: 100 },
      points: Array.from({ length: 300 }, (_, index) => ({
        sourceDeltaId: `auto-${index + 1}`,
        actionId: '',
        actorId: 'actor-a',
        trackKey: 'selfEnergyChange',
        timeMs: (index + 1) * 100,
        frameIndex: (index + 1) * 6,
        energyDelta: 0.02,
        hitKey: `auto-sp-actor-a-${(index + 1) * 6}`,
        stateSnapshot: {
          after: { selfEnergy: { currentValue: (index + 1) * 0.02 } },
        },
      })),
    };
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        durationMs: 30000,
        runtimeStateCurves,
      }),
    });
    const curve = wrapper.get(
      '[data-testid="workbench-timeline-row"][data-lane-id="energy-actor-a"] [data-testid="workbench-timeline-state-curve"]'
    );

    expect(curve.attributes()).toMatchObject({
      'data-simulation-point-count': '300',
      'data-semantic-node-count': '0',
      'data-point-count': '0',
    });
    expect(
      curve
        .get('[data-testid="workbench-timeline-state-curve-line"]')
        .attributes('data-point-count')
    ).toBe('2');
    expect(
      curve.findAll('[data-testid="workbench-timeline-state-curve-node"]')
    ).toHaveLength(0);
  });

  it('scrubs one 60fps cursor through actions, eight curves, and runtime points', async () => {
    const runtimeStateCurves = createRuntimeTimelineStateCurves();
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        actors: [
          { id: 'actor-a', name: '末音', initialSp: 0, stats: { maxSp: 1 } },
          {
            id: 'actor-b',
            name: '寒悠悠',
            initialSp: 0,
            stats: { maxSp: 1 },
          },
          { id: 'actor-c', name: '芃芃', initialSp: 0, stats: { maxSp: 1 } },
        ],
        durationMs: 3000,
        cursorFrameIndex: 0,
        enemy: {
          id: 'enemy-a',
          name: '训练假人',
          stats: { maxHp: 1000, maxToughness: 100 },
        },
        runtimeStateCurves,
        runtimeStatePointContexts: [
          {
            statePointId: 'runtime-energy-b',
            row: { sourceDeltaId: 'energy-b' },
          },
          { statePointId: 'runtime-hp-a', row: { sourceDeltaId: 'hp-a' } },
          {
            statePointId: 'runtime-toughness-a',
            row: { sourceDeltaId: 'toughness-a' },
          },
        ],
        mainFlowCommandSurface: createInjectedMainFlowCommandSurface(),
      }),
    });
    const curve = laneId =>
      wrapper.get(
        `[data-testid="workbench-timeline-row"][data-lane-id="${laneId}"] [data-testid="workbench-timeline-state-curve"]`
      );

    expect(curve('energy-actor-b').attributes('data-cursor-value')).toBe('0');
    expect(curve('enemy-hp-curve').attributes('data-cursor-value')).toBe(
      '1000'
    );
    expect(curve('enemy-toughness-curve').attributes('data-cursor-value')).toBe(
      '100'
    );

    await wrapper.setProps({ cursorFrameIndex: 90 });
    expect(
      wrapper
        .get('[data-testid="workbench-timeline-frame-cursor"]')
        .attributes()
    ).toMatchObject({
      'data-frame-index': '90',
      'data-time-ms': '1500',
      style: 'left: 50%;',
    });
    expect(
      wrapper
        .get('[data-testid="workbench-timeline-scale-cursor"]')
        .attributes('style')
    ).toBe('left: 50%;');
    expect(curve('energy-actor-b').attributes('data-cursor-value')).toBe('0.5');
    expect(curve('enemy-hp-curve').attributes('data-cursor-value')).toBe('900');
    expect(curve('enemy-toughness-curve').attributes('data-cursor-value')).toBe(
      '100'
    );
    expect(
      wrapper
        .get(
          '[data-testid="workbench-timeline-action"][data-action-id="action-b"]'
        )
        .attributes('data-cursor-active')
    ).toBe('true');

    await curve('enemy-hp-curve')
      .get('[data-testid="workbench-timeline-state-curve-node"]')
      .trigger('click');
    expect(wrapper.emitted('select-timeline-frame')?.at(-1)?.[0]).toEqual({
      frameIndex: 72,
      timeMs: 1200,
      statePointId: 'runtime-hp-a',
      source: 'timeline-runtime-curve',
    });
    expect(getLastDispatchedFlowAction(wrapper)).toMatchObject({
      kind: 'select-runtime-state-point',
      source: 'timeline-surface-test',
      actionId: 'action-a',
      statePointId: 'runtime-hp-a',
      canRun: true,
    });

    const lane = wrapper.get('[data-testid="workbench-timeline-lane"]');
    lane.element.getBoundingClientRect = () => createRect(0, 0, 600, 240);
    lane.element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, clientX: 450, clientY: 120 })
    );
    expect(wrapper.emitted('select-timeline-frame')?.at(-1)?.[0]).toEqual({
      frameIndex: 135,
      timeMs: 2250,
      statePointId: '',
      source: 'timeline-grid',
    });
    wrapper.unmount();
  });

  it('keeps the scale and timeline horizontal scroll positions synchronized', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps(),
    });
    const scale = wrapper.get(
      '[data-testid="workbench-timeline-scale-viewport"]'
    );
    const timeline = wrapper.get('[data-testid="workbench-timeline-viewport"]');

    timeline.element.scrollLeft = 160;
    await timeline.trigger('scroll');
    expect(scale.element.scrollLeft).toBe(160);

    scale.element.scrollLeft = 75;
    await scale.trigger('scroll');
    expect(timeline.element.scrollLeft).toBe(75);
  });

  it('exposes frame playback, speed, and cycle-section controls', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: createTimelineProps({
        playbackRunning: true,
        playbackRate: 2,
        playbackRangeMode: 'section',
        playbackRange: {
          startFrame: 60,
          endFrame: 120,
        },
        cycleBoundaries: [{ id: 'cycle-boundary-0001', timeMs: 1000 }],
        selectedCycleSection: {
          sectionId: 'cycle-section-02',
          startMs: 1000,
          endMs: 2000,
        },
      }),
    });

    expect(
      wrapper
        .get('[data-testid="workbench-timeline-grid-preview"]')
        .attributes()
    ).toMatchObject({
      'data-playback-running': 'true',
      'data-playback-rate': '2',
      'data-playback-range-mode': 'section',
    });
    expect(
      wrapper
        .get('[data-testid="workbench-timeline-playback-controls"]')
        .attributes()
    ).toMatchObject({
      'data-running': 'true',
      'data-range-start-frame': '60',
      'data-range-end-frame': '120',
    });

    await wrapper
      .get('[data-testid="workbench-timeline-playback-toggle"]')
      .trigger('click');
    await wrapper
      .get('[data-testid="workbench-timeline-step-backward"]')
      .trigger('click');
    await wrapper
      .get('[data-testid="workbench-timeline-step-forward"]')
      .trigger('click');
    await wrapper
      .get('[data-testid="workbench-timeline-playback-rate"]')
      .setValue('0.5');
    await wrapper
      .get(
        '[data-testid="workbench-timeline-playback-range-mode"][data-range-mode="axis"]'
      )
      .trigger('click');

    expect(wrapper.emitted('toggle-timeline-playback')).toHaveLength(1);
    expect(wrapper.emitted('step-timeline-frame')).toEqual([[-1], [1]]);
    expect(wrapper.emitted('update-playback-rate')?.at(-1)?.[0]).toBe('0.5');
    expect(wrapper.emitted('update-playback-range-mode')?.at(-1)?.[0]).toBe(
      'axis'
    );
  });

  it('renders, selects, drags, and opens persisted cycle boundaries', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        cycleBoundaries: [
          { id: 'cycle-boundary-0001', timeMs: 1000 },
          { id: 'cycle-boundary-0002', timeMs: 2000 },
        ],
        selectedCycleBoundaryId: 'cycle-boundary-0001',
        selectedCycleSection: {
          sectionId: 'cycle-section-02',
          startMs: 1000,
          endMs: 2000,
        },
      }),
    });
    const timeline = wrapper.get(
      '[data-testid="workbench-timeline-grid-preview"]'
    );
    const lane = wrapper.get('[data-testid="workbench-timeline-lane"]');
    lane.element.getBoundingClientRect = () => createRect(0, 0, 600, 240);
    expect(timeline.attributes()).toMatchObject({
      'data-cycle-boundary-count': '2',
      'data-selected-cycle-boundary-id': 'cycle-boundary-0001',
    });
    expect(
      wrapper
        .get('[data-testid="workbench-cycle-section-highlight"]')
        .attributes('data-section-id')
    ).toBe('cycle-section-02');
    const boundary = wrapper.get(
      '[data-testid="workbench-cycle-boundary"][data-boundary-id="cycle-boundary-0001"]'
    );
    expect(boundary.classes()).toContain('selected');
    expect(Number(boundary.attributes('data-time-ms'))).toBe(1000);

    boundary.element.dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: 200,
      })
    );
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 300 }));
    await nextTick();
    expect(Number(boundary.attributes('data-time-ms'))).toBe(1500);
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 300 }));
    await nextTick();

    expect(wrapper.emitted('select-cycle-boundary')?.at(-1)?.[0]).toBe(
      'cycle-boundary-0001'
    );
    expect(wrapper.emitted('update-cycle-boundary')?.at(-1)?.[0]).toEqual({
      boundaryId: 'cycle-boundary-0001',
      timeMs: 1500,
    });
    await boundary.trigger('contextmenu', { clientX: 120, clientY: 80 });
    expect(
      wrapper.emitted('open-cycle-boundary-context-menu')?.at(-1)?.[0]
    ).toMatchObject({
      boundaryId: 'cycle-boundary-0001',
      x: 120,
      y: 80,
    });
    wrapper.unmount();
  });

  it('selects intersecting actions with the frame box tool', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        boxSelectionMode: true,
      }),
    });
    const lane = wrapper.get('[data-testid="workbench-timeline-lane"]');
    lane.element.getBoundingClientRect = () => createRect(0, 0, 600, 240);
    const [firstAction, secondAction] = wrapper.findAll(
      '[data-testid="workbench-timeline-action"]'
    );
    firstAction.element.getBoundingClientRect = () =>
      createRect(20, 15, 120, 42);
    secondAction.element.getBoundingClientRect = () =>
      createRect(220, 125, 120, 42);

    lane.element.dispatchEvent(
      new MouseEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: 5,
        clientY: 5,
      })
    );
    window.dispatchEvent(
      new MouseEvent('pointermove', { clientX: 160, clientY: 90 })
    );
    await nextTick();
    expect(
      wrapper.find('[data-testid="workbench-timeline-box-selection"]').exists()
    ).toBe(true);
    window.dispatchEvent(
      new MouseEvent('pointerup', { clientX: 160, clientY: 90 })
    );
    await nextTick();

    expect(wrapper.emitted('select-action-group')?.at(-1)?.[0]).toEqual({
      actionIds: ['action-a'],
      primaryActionId: 'action-a',
      mode: 'replace',
    });
    wrapper.unmount();
  });

  it('cycles compactPlanning playback rate pill and selects duration from popover while keeping sr-only selects synced', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        ...createTimelineProps(),
        compactPlanning: true,
        planningMode: true,
        playbackRate: 1,
        durationMs: 15000,
      },
    });

    expect(wrapper.get('[data-testid="workbench-timeline-playback-rate"]').classes()).toContain('cn-sr-only');
    expect(wrapper.get('[data-testid="workbench-timeline-duration-select"]').classes()).toContain('cn-sr-only');

    const ratePill = wrapper.get('[data-testid="cn-playback-rate-pill"]');
    expect(ratePill.text()).toBe('1x');
    await ratePill.trigger('click');
    expect(wrapper.emitted('update-playback-rate')?.at(-1)).toEqual([1.5]);

    await wrapper.setProps({ playbackRate: 2 });
    await ratePill.trigger('click');
    expect(wrapper.emitted('update-playback-rate')?.at(-1)).toEqual([0.5]);

    const durationPill = wrapper.get('[data-testid="cn-duration-pill"]');
    expect(durationPill.text()).toContain('15s');
    await durationPill.trigger('click');
    await nextTick();
    expect(wrapper.find('[data-testid="cn-duration-popover"]').exists()).toBe(true);

    await wrapper.get('[data-testid="cn-duration-option-60000"]').trigger('click');
    await nextTick();
    expect(wrapper.emitted('update-duration')?.at(-1)).toEqual([60000]);
    expect(wrapper.find('[data-testid="cn-duration-popover"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it('emits select-focus-item when clicking a read-only derived action block in compactPlanning', async () => {
    const derivedKiboAuto = {
      id: 'kibo-auto-1',
      name: '奇波普攻',
      actorId: 'actor-a',
      type: 'kiboEvent',
      startMs: 1200,
      durationMs: 600,
      sourceTriggeredFragment: true,
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        ...createTimelineProps({
          actions: [derivedKiboAuto],
        }),
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
      },
    });
    await nextTick();
    const block = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="kibo-auto-1"]');
    await block.trigger('click');
    expect(wrapper.emitted('select-focus-item')?.at(-1)?.[0]).toMatchObject({
      kind: 'action',
      id: 'kibo-auto-1',
      fromTimelineClick: true,
    });
    wrapper.unmount();
  });

  it('keeps expanded lane vertical geometry aligned (action block, hit diamond, and CD rail) when curves are collapsed', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        ...createTimelineProps({
          actions: [
            createAction({ id: 'act-1', name: '星鸣技', actorId: 'actor-a', startMs: 0 }),
          ],
        }),
        compactPlanning: true,
        planningMode: true,
        cnCurvesCollapsed: true,
        cnCurvesStatus: 'updating',
        cnTimelineOverlays: { buffBars: [], cooldownBars: [], markTracks: [], enemyDebuffs: [] },
        cnResourceCurves: {
          durationMs: 10000,
          toughness: { max: 5000, points: [{ timeMs: 0, value: 5000 }], breakWindows: [], thresholds: { jointStrike: 0.7, critical: 0.25 } },
          sp: { max: 100, series: [{ actorId: 'actor-a', points: [{ timeMs: 0, value: 50 }], events: [] }] },
        },
        cnDefaultHits: [
          { hitKey: 'h-1', actorId: 'actor-a', laneKind: 'actor-action', timeMs: 300, damage: 1200, skillName: '星鸣技', ownerName: '末音' },
        ],
        durationMs: 10000,
      },
    });
    await nextTick();
    const row = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-kind="actor-action"]');
    const rowH = Number(row.attributes('style').match(/height:\s*(\d+)px/u)?.[1] ?? 0);
    const cdTop = Number(row.attributes('style').match(/--cn-cd-top:\s*(\d+)px/u)?.[1] ?? 0);
    const cdBottom = Number(row.attributes('style').match(/--cn-cd-bottom:\s*(\d+)px/u)?.[1] ?? 0);
    const cdHeight = Number(row.attributes('style').match(/--cn-cd-height:\s*(\d+)px/u)?.[1] ?? 0);
    const actionBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-1"]');
    const actionTop = Number(actionBlock.attributes('style').match(/top:\s*(\d+)px/u)?.[1] ?? 0);
    const actionH = Number(actionBlock.attributes('style').match(/height:\s*(\d+)px/u)?.[1] ?? 0);
    const hitEl = wrapper.get('[data-testid="cn-timeline-review-hit"]');
    const hitTop = Number(hitEl.attributes('style').match(/top:\s*(\d+)px/u)?.[1] ?? 0);
    expect(rowH).toBeGreaterThan(94);
    expect(actionH).toBeGreaterThan(28);
    expect(hitTop).toBeGreaterThanOrEqual(actionTop + actionH);
    expect(cdTop).toBeGreaterThan(hitTop);
    expect(cdTop).toBeLessThan(rowH);
    expect(cdBottom).toBeGreaterThanOrEqual(6);
    expect(cdTop + cdHeight + cdBottom).toBe(rowH);
    expect(wrapper.get('[data-testid="cn-sync-curves-status"]').text()).toContain('更新中');
    wrapper.unmount();
  });

  it('reserves 1 stop-watch ruler row in compactPlanning before clockTrace arrives so first settlement causes 0px ruler shift', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        clockTrace: null,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, timeStop: true },
      }),
    });
    await nextTick();
    const scale = wrapper.get('.timeline-scale');
    // Before first report arrives (clockTrace = null): 1 row reserved
    expect(scale.element.style.getPropertyValue('--timestop-ruler-rows')).toBe('1');

    // First report with 1-row clockTrace arrives: still 1 row -> 0px vertical shift
    await wrapper.setProps({
      clockTrace: {
        source: 'predicted',
        intervals: [
          { clock: 'campaign', startElapsedMs: 2600, endElapsedMs: 3600 },
          { clock: 'campaign', startElapsedMs: 7000, endElapsedMs: 7850 },
        ],
      },
    });
    await nextTick();
    expect(scale.element.style.getPropertyValue('--timestop-ruler-rows')).toBe('1');
    expect(wrapper.findAll('[data-testid="cn-timestop-ruler"]')).toHaveLength(2);

    // Turning off timeStop layer collapses the reserved row to 0
    await wrapper.setProps({
      cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, timeStop: false },
    });
    await nextTick();
    expect(scale.element.style.getPropertyValue('--timestop-ruler-rows')).toBe('0');
    wrapper.unmount();
  });

  it('keeps stop-watch ruler strictly single-row at 0.5x zoom with 3 adjacent pauses and restores all labels when zoomed in', async () => {
    const intervals = [
      { clock: 'campaign', startElapsedMs: 1200, endElapsedMs: 2200 },
      { clock: 'campaign', startElapsedMs: 2300, endElapsedMs: 3150 },
      { clock: 'campaign', startElapsedMs: 3300, endElapsedMs: 5400 },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        clockTrace: null,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, timeStop: true },
      }),
    });
    await nextTick();
    const zoomInput = wrapper.get('[data-testid="workbench-timeline-zoom-input"]');
    await zoomInput.setValue('0.5');
    await nextTick();

    const scale = wrapper.get('.timeline-scale');
    expect(scale.element.style.getPropertyValue('--timestop-ruler-rows')).toBe('1');

    // Arrival of 3 closely-spaced pauses at 0.5x must keep rows === 1 and omit colliding text
    await wrapper.setProps({ clockTrace: { source: 'predicted', intervals } });
    await nextTick();

    expect(scale.element.style.getPropertyValue('--timestop-ruler-rows')).toBe('1');
    const chipsAt05x = wrapper.findAll('[data-testid="cn-timestop-ruler"]');
    expect(chipsAt05x).toHaveLength(3);
    expect(chipsAt05x.map(c => Number(c.element.style.getPropertyValue('--timestop-row')))).toEqual([0, 0, 0]);
    expect(chipsAt05x.some(c => c.attributes('data-text-omitted') === 'true')).toBe(true);
    expect(chipsAt05x.some(c => c.attributes('data-text-omitted') !== 'true')).toBe(true);
    expect(chipsAt05x.every(c => (c.attributes('data-cn-tooltip') || '').includes('停表'))).toBe(true);
    expect(wrapper.findAll('[data-testid="cn-timestop-curtain"]')).toHaveLength(3);

    // Zooming in to 2.75x shows all 3 duration labels cleanly on row 0
    await zoomInput.setValue('2.75');
    await nextTick();
    expect(scale.element.style.getPropertyValue('--timestop-ruler-rows')).toBe('1');
    const chipsAt275x = wrapper.findAll('[data-testid="cn-timestop-ruler"]');
    expect(chipsAt275x.map(c => c.text())).toEqual(['1s', '0.85s', '2.1s']);
    expect(chipsAt275x.every(c => c.attributes('data-text-omitted') !== 'true')).toBe(true);
    expect(chipsAt275x.map(c => Number(c.element.style.getPropertyValue('--timestop-row')))).toEqual([0, 0, 0]);
    wrapper.unmount();
  });

  it('renders 3 native handoff ruler marker kinds, merges close points with ms deltas, and omits unbacked sustained lines during drag', async () => {
    const actions = [
      {
        ...createAction({ id: 'act-e', name: '星鸣技', actorId: 'actor-101010', startMs: 0 }),
        actorCharacterId: 101010,
        skillId: 10101012,
        inputSkillId: 10101012,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        durationMs: 1600,
      },
      {
        ...createAction({ id: 'act-r', name: '星决技', actorId: 'actor-101010', startMs: 4620 }),
        actorCharacterId: 101010,
        skillId: 10101013,
        inputSkillId: 10101013,
        actionKind: 'ultimate',
        inputActionKind: 'ultimate',
        durationMs: 1200,
      },
    ];
    const distinctGuide = {
      sourceSnapshotId: 'cn-pc-3217420-planning',
      prefixKey: 'pk-1',
      actorId: 'actor-101010',
      actionId: 'act-e',
      next: { actorId: 'actor-101010', inputType: 4, skillId: 10101013, gesture: 'tap' },
      nextActionKey: '["actor-101010",4,10101013,null,null,"tap",null]',
      naturalStopMs: 4620,
      earliest: { inputAtMs: 400, effectiveAtMs: 400, evidence: 'replayed', route: 'stop' },
      sustained: { inputAtMs: 1200, effectiveAtMs: 1200, evidence: 'static', gesture: 'buffer', route: 'stop' },
      safe: { inputAtMs: 2400, effectiveAtMs: 2400, evidence: 'replayed', route: 'stop' },
      status: 'verified',
      reasons: [],
      missingHitKeys: [],
      tailContinues: true,
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        snapMs: 20,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions,
        selectedActionId: 'act-r',
        selectedActionIds: ['act-r'],
        cnHandoffGuides: [distinctGuide],
        cnHandoffPrefixKey: 'pk-1',
      }),
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 1000, bottom: 200, width: 1000, height: 200, x: 0, y: 0, toJSON: () => ({}),
    });
    await nextTick();

    const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 500, clientY: 60 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 480, clientY: 60 }));
    await nextTick();

    const markers = wrapper.findAll('[data-testid="cn-handoff-marker"]');
    expect(markers).toHaveLength(3);
    expect(markers.map(m => m.attributes('data-handoff-kind'))).toEqual(['earliest', 'sustained', 'safe']);
    expect(markers[0].get('[data-testid="cn-handoff-marker-label"]').text()).toBe('最早可断');
    expect(markers[0].attributes('data-cn-tooltip')).toContain('可能丢后端伤');
    expect(markers[1].get('[data-testid="cn-handoff-marker-label"]').text()).toBe('预输入');
    expect(markers[2].get('[data-testid="cn-handoff-marker-label"]').text()).toBe('不丢伤最佳衔接');
    // 60fps Teleport floating ghost & dimmed origin outline & align line appear immediately
    expect(document.body.querySelector('[data-testid="cn-action-drag-ghost"]')).not.toBeNull();
    expect(wrapper.find('[data-testid="cn-action-drag-origin"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cn-action-drag-align-line"]').exists()).toBe(true);

    // Without sustained evidence, no sustained marker is fabricated
    await wrapper.setProps({ cnHandoffGuides: [{ ...distinctGuide, sustained: null }] });
    await nextTick();
    const withoutSustained = wrapper.findAll('[data-testid="cn-handoff-marker"]');
    expect(withoutSustained.map(m => m.attributes('data-handoff-kind'))).toEqual(['earliest', 'safe']);

    // Clustered (<12px apart) points merge into one marker preserving ms deltas and favoring safe
    await wrapper.setProps({
      cnHandoffGuides: [{
        ...distinctGuide,
        earliest: { inputAtMs: 1440, effectiveAtMs: 1440, evidence: 'replayed', route: 'stop' },
        sustained: { inputAtMs: 1440, effectiveAtMs: 1440, evidence: 'static', gesture: 'buffer', route: 'stop' },
        safe: { inputAtMs: 1480, effectiveAtMs: 1480, evidence: 'replayed', route: 'stop' },
      }],
    });
    await nextTick();
    const merged = wrapper.findAll('[data-testid="cn-handoff-marker"]');
    expect(merged).toHaveLength(1);
    expect(merged[0].attributes('data-handoff-kind')).toBe('safe');
    expect(merged[0].attributes('data-merged-count')).toBe('3');
    expect(merged[0].attributes('data-delta-ms')).toBe('-40,-40,0');
    expect(merged[0].get('[data-testid="cn-handoff-marker-label"]').text()).toContain('不丢伤最佳衔接');
    expect(merged[0].get('[data-testid="cn-handoff-marker-label"]').text()).toContain('-40ms');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();
    expect(wrapper.find('[data-testid="cn-handoff-ruler"]').exists()).toBe(false);
    expect(document.body.querySelector('[data-testid="cn-action-drag-ghost"]')).toBeNull();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();
    wrapper.unmount();
  });

  it('micro-snaps block start within 6px preferring safe at equal distance, disables on Alt, rolls back on Esc, and keeps multi-select spacing', async () => {
    const actions = [
      {
        ...createAction({ id: 'act-e', name: '星鸣技', actorId: 'actor-101010', startMs: 0 }),
        actorCharacterId: 101010,
        skillId: 10101012,
        inputSkillId: 10101012,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        durationMs: 1400,
      },
      {
        ...createAction({ id: 'act-r', name: '星决技', actorId: 'actor-101010', startMs: 3000 }),
        actorCharacterId: 101010,
        skillId: 10101013,
        inputSkillId: 10101013,
        actionKind: 'ultimate',
        inputActionKind: 'ultimate',
        durationMs: 1000,
      },
      {
        ...createAction({ id: 'act-a', name: '普攻', actorId: 'actor-101010', startMs: 4500 }),
        actorCharacterId: 101010,
        skillId: 10101001,
        inputSkillId: 10101001,
        actionKind: 'normal-attack',
        inputActionKind: 'normal-attack',
        durationMs: 600,
      },
    ];
    // At durationMs=10000 and width=1000px: 1px = 10ms.
    // earliest=1400ms (140px), safe=1480ms (148px). Equidistant midpoint = 144px (4px from each, both <= 6px).
    const guide = {
      sourceSnapshotId: 'cn-pc-3217420-planning',
      prefixKey: 'pk-snap',
      actorId: 'actor-101010',
      actionId: 'act-e',
      next: { actorId: 'actor-101010', inputType: 4, skillId: 10101013, gesture: 'tap' },
      nextActionKey: '["actor-101010",4,10101013,null,null,"tap",null]',
      naturalStopMs: 3000,
      earliest: { inputAtMs: 1400, effectiveAtMs: 1400, evidence: 'replayed', route: 'stop' },
      sustained: null,
      safe: { inputAtMs: 1480, effectiveAtMs: 1480, evidence: 'replayed', route: 'stop' },
      status: 'verified',
      reasons: [],
      missingHitKeys: [],
      tailContinues: true,
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        snapMs: 20,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions,
        selectedActionId: 'act-r',
        selectedActionIds: ['act-r', 'act-a'],
        cnHandoffGuides: [guide],
        cnHandoffPrefixKey: 'pk-snap',
      }),
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 1000, bottom: 200, width: 1000, height: 200, x: 0, y: 0, toJSON: () => ({}),
    });
    await nextTick();

    // Grab act-r (start=3000ms -> 300px) in the MIDDLE of the block at clientX=350 (50px grab offset!)
    const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 350, clientY: 60 }));

    // Move mouse to clientX=194 -> block start = 194 - 50 = 144px (equidistant 4px from earliest=140px and safe=148px!)
    // Must snap BLOCK START (not mouse grab point) to SAFE (1480ms)!
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 194, clientY: 60 }));
    await nextTick();
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('1480');
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('safe');
    expect(wrapper.get('[data-testid="cn-drag-feedback"]').text()).toContain('不丢伤最佳衔接 · 1.48s');
    const ghost = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
    expect(ghost?.textContent).toContain('不丢伤最佳衔接');

    // Hold Alt -> temporarily disables micro-snapping, slides freely to 1440ms
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true }));
    await nextTick();
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('1440');
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');

    // Release Alt -> snaps back to safe (1480ms), then commit with pointerup -> preserves multi-select relative spacing!
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', altKey: false }));
    await nextTick();
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('1480');
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 194, clientY: 60, altKey: false }));
    await nextTick();

    const [movePayload] = wrapper.emitted('move-selected-actions').at(-1);
    expect(movePayload).toMatchObject({
      actionIds: ['act-r', 'act-a'],
      primaryActionId: 'act-r',
      offsetMs: -1520, // 3000 - 1520 = 1480ms; act-a stays 1500ms after act-r (4500 - 1520 = 2980ms)
      exactTime: true,
    });
    wrapper.unmount();
  });

  it('rolls back single, multi-select, and switch drags when released outside visible timeline bounds (FixActionHandoffWorkbenchDragReview)', async () => {
    const actions = [
      {
        ...createAction({ id: 'act-e', name: '星鸣技', actorId: 'actor-112002', startMs: 0 }),
        actorCharacterId: 112002,
        skillId: 11200212,
        actionKind: 'star-skill',
        durationMs: 1200,
      },
      {
        ...createAction({ id: 'act-r', name: '星决技', actorId: 'actor-112002', startMs: 2000 }),
        actorCharacterId: 112002,
        skillId: 11200213,
        actionKind: 'ultimate',
        durationMs: 1200,
      },
      {
        id: 'sw-1',
        type: 'switch',
        name: '切人',
        actorId: 'actor-112002',
        actorCharacterId: 112002,
        targetActorId: 'actor-101010',
        targetCharacterId: 101010,
        startMs: 3600,
        durationMs: 0,
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        snapMs: 20,
        actors: [
          { id: 'actor-112002', characterId: 112002, name: '艾妮丝' },
          { id: 'actor-101010', characterId: 101010, name: '涂山小玉' },
        ],
        actions,
        selectedActionId: 'act-e',
        selectedActionIds: ['act-e'],
      }),
    });
    const laneEl = wrapper.get('[data-testid="workbench-timeline-lane"]').element;
    laneEl.getBoundingClientRect = () => ({ left: 200, top: 200, right: 1200, bottom: 597, width: 1000, height: 397, x: 200, y: 200, toJSON: () => ({}) });
    wrapper.get('[data-testid="workbench-timeline-viewport"]').element.getBoundingClientRect = () => ({ left: 200, top: 200, right: 1200, bottom: 597, width: 1000, height: 397, x: 200, y: 200, toJSON: () => ({}) });
    wrapper.get('[data-testid="workbench-timeline-shell"]').element.getBoundingClientRect = () => ({ left: 0, top: 200, right: 1200, bottom: 597, width: 1200, height: 397, x: 0, y: 200, toJSON: () => ({}) });
    wrapper.get('[data-testid="workbench-timeline-scale-viewport"]').element.getBoundingClientRect = () => ({ left: 200, top: 160, right: 1200, bottom: 200, width: 1000, height: 40, x: 200, y: 160, toJSON: () => ({}) });
    await vi.dynamicImportSettled();
    await flushPromises();
    await nextTick();

    // 1) Single action moved right, then dropped below timeline bottom (y=629 > 597, e.g. onto cn-marks-viewport) -> rollback!
    const blockE = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-e"]');
    blockE.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 220, clientY: 250 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 520, clientY: 250 }));
    await nextTick();
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 520, clientY: 629 }));
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-action-drag-ghost"]')?.getAttribute('data-out-of-bounds')).toBe('true');
    expect(wrapper.get('[data-testid="cn-drag-feedback"]').text()).toContain('已拖出时间轴');
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 520, clientY: 629 }));
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();
    expect(document.body.querySelector('[data-testid="cn-action-drag-ghost"]')).toBeNull();

    // 2) Multi-select batch released horizontally past right edge (x=1240 > 1200) -> rollback!
    await wrapper.setProps({ selectedActionIds: ['act-e', 'act-r'] });
    blockE.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 220, clientY: 250 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 1240, clientY: 250 }));
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 1240, clientY: 250 }));
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();

    // 3) Switch marker released left of timeline track (x=120 < 200) -> rollback!
    await wrapper.setProps({ selectedActionId: 'sw-1', selectedActionIds: ['sw-1'] });
    const swEl = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="sw-1"]');
    swEl.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 560, clientY: 250 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 120, clientY: 250 }));
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 120, clientY: 250 }));
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();

    // 4) Valid release INSIDE bounds still commits cleanly!
    await wrapper.setProps({ selectedActionId: 'act-e', selectedActionIds: ['act-e'] });
    blockE.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 220, clientY: 250 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 290, clientY: 250 }));
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 290, clientY: 250 }));
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toHaveLength(1);
    expect(wrapper.emitted('move-selected-actions')[0][0]).toMatchObject({ actionIds: ['act-e'], offsetMs: 700 });
    wrapper.unmount();
  });

  it('never borrows another predecessor handoff guide (100/120/140ms counterexample) and isolates prefix/gesture/anchor (FixActionHandoffWorkbenchDragReview)', async () => {
    const baseActions = [
      {
        ...createAction({ id: 'act-a1', name: '普攻1', actorId: 'actor-112002', startMs: 0 }),
        actorCharacterId: 112002,
        skillId: 11200201,
        inputSkillId: 11200201,
        actionKind: 'normal-attack',
        inputActionKind: 'normal-attack',
        durationMs: 120,
      },
      {
        ...createAction({ id: 'act-e', name: '星鸣技', actorId: 'actor-112002', startMs: 120 }),
        actorCharacterId: 112002,
        skillId: 11200212,
        inputSkillId: 11200212,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        durationMs: 380,
      },
      {
        ...createAction({ id: 'act-r', name: '星决技', actorId: 'actor-112002', startMs: 500 }),
        actorCharacterId: 112002,
        skillId: 11200213,
        inputSkillId: 11200213,
        actionKind: 'ultimate',
        inputActionKind: 'ultimate',
        durationMs: 800,
      },
    ];
    // Only E -> R has evidence (earliest=140ms). A1 -> R has NO guide!
    const eToRGuide = {
      sourceSnapshotId: 'cn-pc-3217420-planning',
      prefixKey: 'pk-anise',
      actorId: 'actor-112002',
      actionId: 'act-e',
      anchorMs: null,
      next: { actorId: 'actor-112002', inputType: 4, skillId: 11200213, gesture: 'tap' },
      nextActionKey: '["actor-112002",4,11200213,null,null,"tap",null]',
      naturalStopMs: 500,
      earliest: { inputAtMs: 140, effectiveAtMs: 140, evidence: 'replayed', route: 'stop' },
      sustained: null,
      safe: null,
      status: 'candidate',
      reasons: [],
      missingHitKeys: [],
      tailContinues: null,
    };
    // durationMs=1000, width=1000 -> 1px = 1ms? Wait: use durationMs=10000, width=1000 -> 1px = 10ms, so 100ms=10px, 120ms=12px, 140ms=14px (4px from 100ms, within 6px!).
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        snapMs: 20,
        actors: [{ id: 'actor-112002', characterId: 112002, name: '艾妮丝' }],
        actions: baseActions,
        selectedActionId: 'act-r',
        selectedActionIds: ['act-r'],
        cnHandoffGuides: [eToRGuide],
        cnHandoffPrefixKey: 'pk-anise',
      }),
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 1000, bottom: 200, width: 1000, height: 200, x: 0, y: 0, toJSON: () => ({}),
    });
    await nextTick();

    const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
    // Grab act-r at its start (500ms -> 50px)
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 50, clientY: 60 }));

    // Drag to 100ms (10px) -> predecessor is A1 (0ms), NOT E (120ms)!
    // Even though 140ms (14px) is only 4px away, MUST NOT show E->R marker and MUST NOT snap to 140ms!
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 10, clientY: 60 }));
    await nextTick();
    expect(wrapper.findAll('[data-testid="cn-handoff-marker"]')).toHaveLength(0);
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('100');
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');

    // Drag to 136ms (13.6px, after E at 120ms, 0.4px from 140ms) -> predecessor IS E -> shows E->R marker & snaps to 140ms!
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 13.6, clientY: 60 }));
    await nextTick();
    expect(wrapper.findAll('[data-testid="cn-handoff-marker"]')).toHaveLength(1);
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('140');
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('earliest');

    // Mismatched gesture ('hold' vs 'tap') must NOT match even when predecessor IS E!
    await wrapper.setProps({
      cnHandoffGuides: [{ ...eToRGuide, next: { ...eToRGuide.next, gesture: 'hold' } }],
    });
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 13.6, clientY: 60 }));
    await nextTick();
    expect(wrapper.findAll('[data-testid="cn-handoff-marker"]')).toHaveLength(0);
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();

    // If dragged R originally started BEFORE E (e.g. R=80ms, E=120ms), dragging R past E alters E's prefix -> must NOT snap!
    await wrapper.setProps({
      cnHandoffGuides: [eToRGuide],
      actions: [baseActions[0], { ...baseActions[2], startMs: 80 }, baseActions[1]],
    });
    await nextTick();
    const movedBlockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
    movedBlockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 8, clientY: 60 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 13.6, clientY: 60 }));
    await nextTick();
    expect(wrapper.findAll('[data-testid="cn-handoff-marker"]')).toHaveLength(0);
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    wrapper.unmount();
  });

  it('requires >= 4px physical pointer displacement before activating drag, handoff micro-snap, or commit', async () => {
    const baseActions = [
      {
        id: 'act-a1',
        name: '普通攻击',
        timelineName: '普通攻击',
        type: 'skill',
        actionKind: 'normal-attack',
        actorId: 'actor-112002',
        actorCharacterId: 112002,
        skillId: 11200201,
        inputSkillId: 11200201,
        startMs: 0,
        durationMs: 260,
      },
      {
        id: 'act-e',
        name: '星鸣技',
        timelineName: '星鸣技',
        type: 'skill',
        actionKind: 'star-skill',
        actorId: 'actor-112002',
        actorCharacterId: 112002,
        skillId: 11200212,
        inputSkillId: 11200212,
        startMs: 120,
        durationMs: 1200,
      },
      {
        id: 'act-r',
        name: '星决技',
        timelineName: '星决技',
        type: 'skill',
        actionKind: 'ultimate',
        actorId: 'actor-112002',
        actorCharacterId: 112002,
        skillId: 11200213,
        inputSkillId: 11200213,
        startMs: 200,
        durationMs: 1500,
      },
    ];
    const eToRGuide = {
      sourceSnapshotId: 'cn-pc-3217420-planning',
      prefixKey: 'pk-anise-click',
      actorId: 'actor-112002',
      actionId: 'act-e',
      anchorMs: null,
      next: { actorId: 'actor-112002', inputType: 4, skillId: 11200213, gesture: 'tap' },
      nextActionKey: '["actor-112002",4,11200213,null,null,"tap",null]',
      naturalStopMs: 500,
      earliest: { inputAtMs: 140, effectiveAtMs: 140, evidence: 'replayed', route: 'stop' },
      sustained: null,
      safe: null,
      status: 'candidate',
      reasons: [],
      missingHitKeys: [],
      tailContinues: null,
    };
    // durationMs=15000, width=1000 -> 60ms (200ms -> 140ms) is 4.0px <= 6px micro-snap window!
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        snapMs: 20,
        actors: [{ id: 'actor-112002', characterId: 112002, name: '艾妮丝' }],
        actions: baseActions,
        selectedActionId: 'act-e',
        selectedActionIds: ['act-e'],
        cnHandoffGuides: [eToRGuide],
        cnHandoffPrefixKey: 'pk-anise-click',
      }),
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () =>
      createRect(0, 0, 1000, 200);
    await nextTick();

    const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');

    // 1) Pure zero-displacement click (pointerdown + pointerup + click, NO pointermove):
    // Even though 140ms is only 4px away from 200ms (inside 6px window), MUST NOT snap, preview, or move!
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 60 }));
    await nextTick();
    expect(document.querySelector('[data-testid="cn-action-drag-ghost"]')).toBeNull();
    expect(wrapper.findAll('[data-testid="cn-handoff-marker"]')).toHaveLength(0);
    expect(wrapper.find('[data-testid="cn-action-drag-align-line"]').exists()).toBe(false);
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 40, clientY: 60 }));
    await blockR.trigger('click');
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();
    expect(wrapper.emitted('preview-action-placement')).toBeUndefined();
    expect(wrapper.emitted('clear-action-placement-preview')).toBeUndefined();
    expect(wrapper.emitted('select-action')?.at(-1)?.[0]).toEqual({ actionId: 'act-r', mode: 'replace' });

    // 2) Short jitter < 4px (dx=2, dy=2 -> dist=2.83px < 4) -> still NO drag activation, snap, preview, or move!
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 60 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 42, clientY: 62 }));
    await nextTick();
    expect(document.querySelector('[data-testid="cn-action-drag-ghost"]')).toBeNull();
    expect(wrapper.findAll('[data-testid="cn-handoff-marker"]')).toHaveLength(0);
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 42, clientY: 62 }));
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();
    expect(wrapper.emitted('preview-action-placement')).toBeUndefined();
    expect(wrapper.emitted('clear-action-placement-preview')).toBeUndefined();

    // 3) Alt keydown/keyup while holding before 4px -> NO drag activation, snap, preview, or move!
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 60 }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', altKey: false }));
    await nextTick();
    expect(document.querySelector('[data-testid="cn-action-drag-ghost"]')).toBeNull();
    expect(wrapper.findAll('[data-testid="cn-handoff-marker"]')).toHaveLength(0);
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 40, clientY: 60 }));
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();
    expect(wrapper.emitted('preview-action-placement')).toBeUndefined();

    // 4) Ctrl+click and Shift+click -> selection only, NO drag/move!
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 60, ctrlKey: true }));
    await blockR.trigger('click', { ctrlKey: true });
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 60, shiftKey: true }));
    await blockR.trigger('click', { shiftKey: true });
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toBeUndefined();
    const selectModes = (wrapper.emitted('select-action') ?? []).map(args => args[0]?.mode);
    expect(selectModes).toContain('toggle');
    expect(selectModes).toContain('range');

    // 5) Moving >= 4px activates immediately in the same frame with ghost, markers, 6px snap, Alt override, and valid commit!
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 60 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 36, clientY: 60 }));
    await nextTick();
    expect(document.querySelector('[data-testid="cn-action-drag-ghost"]')).not.toBeNull();
    expect(wrapper.findAll('[data-testid="cn-handoff-marker"]')).toHaveLength(1);
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('140');
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('earliest');

    // Holding Alt disables micro-snap; releasing Alt restores it; pointerup commits exact 140ms (-60ms offset)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true }));
    await nextTick();
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', altKey: false }));
    await nextTick();
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('140');
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 36, clientY: 60, altKey: false }));
    await nextTick();
    expect(wrapper.emitted('move-selected-actions')).toEqual([
      [
        {
          actionIds: ['act-r'],
          primaryActionId: 'act-r',
          offsetMs: -60,
          targetLaneId: null,
          exactTime: true,
        },
      ],
    ]);
    wrapper.unmount();
  });

  it('renders coincident earliest+sustained dual glyphs, avoids 1.25x label/align-pill overlap, and matches preserved left-prefix keys', async () => {
    const actions = [
      {
        id: 'act-e',
        name: '星鸣技',
        timelineName: '星鸣技',
        type: 'skill',
        actionKind: 'star-skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101012,
        inputSkillId: 10101012,
        startMs: 0,
        durationMs: 4620,
      },
      {
        id: 'act-r',
        name: '星决技',
        timelineName: '星决技',
        type: 'skill',
        actionKind: 'ultimate',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        inputSkillId: 10101013,
        startMs: 1480,
        durationMs: 2400,
      },
    ];
    const eToRGuide = {
      sourceSnapshotId: 'cn-pc-3217420-planning',
      prefixKey: 'pk-e-only',
      actorId: 'actor-101010',
      actionId: 'act-e',
      anchorMs: null,
      next: { actorId: 'actor-101010', inputType: 4, skillId: 10101013, gesture: 'tap' },
      nextActionKey: '["actor-101010",4,10101013,null,null,"tap",null]',
      naturalStopMs: 4620,
      earliest: { inputAtMs: 20, effectiveAtMs: 20, evidence: 'replayed', route: 'stop' },
      sustained: { inputAtMs: 20, effectiveAtMs: 20, gesture: 'buffer', evidence: 'replayed', route: 'stop' },
      safe: { inputAtMs: 1480, effectiveAtMs: 1480, evidence: 'replayed', route: 'stop' },
      status: 'verified',
      reasons: [],
      missingHitKeys: [],
      tailContinues: true,
    };
    // 1.25x narrow spacing: 30000ms across 900px -> 20ms at 0.6px, 1480ms at 44.4px (~44px apart)
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        snapMs: 20,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions,
        selectedActionId: 'act-r',
        selectedActionIds: ['act-r'],
        cnHandoffGuides: [eToRGuide],
        // Current full-axis prefixKey is 'pk-er', while preserved left-prefix bucket key 'pk-e-only' is in cnHandoffPrefixKeys!
        cnHandoffPrefixKey: 'pk-er',
        cnHandoffPrefixKeys: ['pk-e-only', 'pk-er'],
      }),
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () =>
      createRect(0, 0, 900, 200);
    await nextTick();

    const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
    // 1) Drag R far right (unsnapped) -> both markers visible with dual glyphs at 20ms and non-overlapping rows!
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 50, clientY: 50 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 250, clientY: 50 }));
    await nextTick();

    const markersUnsnapped = wrapper.findAll('[data-testid="cn-handoff-marker"]');
    expect(markersUnsnapped).toHaveLength(2);
    expect(markersUnsnapped[0].attributes('data-handoff-kinds')).toBe('earliest,sustained');
    expect(markersUnsnapped[0].attributes('data-handoff-glyphs')).toBe('earliest,sustained');
    expect(markersUnsnapped[0].find('[data-handoff-glyph-kind="earliest"]').exists()).toBe(true);
    expect(markersUnsnapped[0].find('[data-handoff-glyph-kind="sustained"]').exists()).toBe(true);
    expect(markersUnsnapped[0].get('[data-testid="cn-handoff-marker-label"]').text()).toBe('最早/预输入 0.02s');
    expect(markersUnsnapped[1].attributes('data-handoff-glyphs')).toBe('safe');
    expect(markersUnsnapped[1].find('[data-handoff-glyph-kind="safe"]').exists()).toBe(true);
    // Markers at 0.6px and 44.4px must stagger onto different rows (row 0 vs row 1) so bounding boxes never overlap!
    const row0 = markersUnsnapped[0].get('[data-testid="cn-handoff-marker-label"]').attributes('data-label-row');
    const row1 = markersUnsnapped[1].get('[data-testid="cn-handoff-marker-label"]').attributes('data-label-row');
    expect(row0).not.toBe(row1);

    // 2) Drag R back into 6px snap window of 1480ms (44.4px) -> snapped marker hides redundant tag (replaced by align pill),
    // and marker 0 moves cleanly to row 1 (top: 18px) so it has 0px overlap with the align pill on row 0 (top: 1px)!
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 52, clientY: 50 }));
    await nextTick();
    const markersSnapped = wrapper.findAll('[data-testid="cn-handoff-marker"]');
    expect(markersSnapped[1].attributes('data-snapped')).toBe('true');
    expect(markersSnapped[1].find('[data-testid="cn-handoff-marker-label"]').exists()).toBe(false);
    expect(markersSnapped[0].get('[data-testid="cn-handoff-marker-label"]').attributes('data-label-row')).toBe('1');
    expect(markersSnapped[0].get('[data-testid="cn-handoff-marker-label"]').attributes('style')).toContain('top: 18px');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    wrapper.unmount();
  });

  it('keeps 2.75x unsnapped safe label off 20ms dual glyphs, uses valid dark-theme handoff selectors, and layers tags above align line', async () => {
    const actions = [
      {
        id: 'act-e',
        name: '星鸣技',
        timelineName: '星鸣技',
        type: 'skill',
        actionKind: 'star-skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101012,
        inputSkillId: 10101012,
        startMs: 0,
        durationMs: 4620,
      },
      {
        id: 'act-r',
        name: '星决技',
        timelineName: '星决技',
        type: 'skill',
        actionKind: 'ultimate',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        inputSkillId: 10101013,
        startMs: 1480,
        durationMs: 2400,
      },
    ];
    const eToRGuide = {
      sourceSnapshotId: 'cn-pc-3217420-planning',
      prefixKey: 'pk-e-only',
      actorId: 'actor-101010',
      actionId: 'act-e',
      anchorMs: null,
      next: { actorId: 'actor-101010', inputType: 4, skillId: 10101013, gesture: 'tap' },
      nextActionKey: '["actor-101010",4,10101013,null,null,"tap",null]',
      naturalStopMs: 4620,
      earliest: { inputAtMs: 20, effectiveAtMs: 20, evidence: 'replayed', route: 'stop' },
      sustained: { inputAtMs: 20, effectiveAtMs: 20, gesture: 'buffer', evidence: 'replayed', route: 'stop' },
      safe: { inputAtMs: 1480, effectiveAtMs: 1480, evidence: 'replayed', route: 'stop' },
      status: 'verified',
      reasons: [],
      missingHitKeys: [],
      tailContinues: true,
    };
    // Simulate 2.75x width where 20ms is ~1.3px (dual glyph at x=1..27px) and 1480ms is ~98px;
    // align pill sitting near x=102px forces safe label to check left-of-stem on Row 0 -> MUST avoid 20ms dual glyph box!
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        snapMs: 20,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions,
        selectedActionId: 'act-r',
        selectedActionIds: ['act-r'],
        cnHandoffGuides: [eToRGuide],
        cnHandoffPrefixKey: 'pk-er',
        cnHandoffPrefixKeys: ['pk-e-only', 'pk-er'],
      }),
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () =>
      createRect(0, 0, 1980, 200);
    await nextTick();

    const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 98, clientY: 50 }));
    // Drag R slightly right (~1580ms -> ~104px, outside 6px of 1480ms so unsnapped, with align pill blocking right of 1480ms)
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 112, clientY: 50 }));
    await nextTick();

    const markers = wrapper.findAll('[data-testid="cn-handoff-marker"]');
    expect(markers).toHaveLength(2);
    const safeLabel = markers[1].get('[data-testid="cn-handoff-marker-label"]');
    const safeRow = safeLabel.attributes('data-label-row');
    const safeLeftOffset = Number.parseFloat(safeLabel.attributes('style')?.match(/left:\s*([-\d.]+)px/)?.[1] ?? '0');
    const safeAbsLeft = (1480 / 30000) * 1980 + safeLeftOffset;
    // Either placed on Row 1 (below glyphs y=3..14px) OR strictly clear of 20ms dual glyph box [1..27px]
    expect(safeRow === '1' || safeAbsLeft >= 30).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    wrapper.unmount();

    // Verify source CSS has no broken cross-component `:global([data-theme='dark']) .compact-planning` selector
    // and layers `.cn-handoff-ruler` above `.cn-library-align-line` so 2px line never cuts through tag text.
    const fs = await import('node:fs');
    const path = await import('node:path');
    const vueSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue'),
      'utf8'
    );
    expect(vueSource).not.toContain(":global([data-theme='dark']) .compact-planning");
    expect(vueSource).toContain(":global([data-theme='dark'] .timeline-panel.compact-planning .cn-library-align-line.is-snap-safe)");
    expect(vueSource).toContain(":global([data-theme='dark'] .timeline-panel .cn-handoff-ruler)");
    const alignLineZ = Number(vueSource.match(/\.compact-planning \.cn-library-align-line\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    const rulerZ = Number(vueSource.match(/\.cn-handoff-ruler\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    expect(rulerZ).toBeGreaterThan(alignLineZ);
  });

  it('projects 0ms static handoff ruler on placed block drag when cnStaticHandoffCatalog is enabled and shows transparent optimal-cutoff bar & tooltip (WireStaticHandoffAndOptimalBarLength)', async () => {
    const actions = [
      {
        id: 'act-e',
        name: '星鸣技',
        flavorName: '落花影',
        timelineName: '星鸣技',
        shortName: 'E',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101012,
        inputSkillId: 10101012,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        startMs: 0,
        durationMs: 4620,
        sourceDurationMs: 4620,
        displayDurationMs: 1480,
        optimalDisplayCutoffMs: 1480,
        optimalDisplayNaturalDurationMs: 4620,
        mainLifecycle: { controlId: 10101012, formIndex: 0, termination: 'configured-frame-count' },
        timing: { status: 'computed' },
        completion: { status: 'natural-end', label: '自然结束' },
      },
      {
        id: 'act-r',
        name: '星决技',
        timelineName: '星决技',
        shortName: 'R',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        inputSkillId: 10101013,
        actionKind: 'ultimate',
        inputActionKind: 'ultimate',
        startMs: 1480,
        durationMs: 7800,
        sourceDurationMs: 7800,
        displayDurationMs: 5160,
        optimalDisplayCutoffMs: 5160,
        optimalDisplayNaturalDurationMs: 7800,
        timing: { status: 'computed' },
        completion: { status: 'natural-end', label: '自然结束' },
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        cnStaticHandoffCatalog: true,
        durationMs: 15000,
        snapMs: 20,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions,
        selectedActionId: 'act-r',
        selectedActionIds: ['act-r'],
        cnHandoffGuides: [],
        cnHandoffPrefixKey: '',
      }),
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 1500, bottom: 200, width: 1500, height: 200, x: 0, y: 0, toJSON: () => ({}),
    });
    await nextTick();

    const blockE = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-e"]');
    expect(blockE.attributes('data-duration-ms')).toBe('4620');
    expect(blockE.attributes('data-display-duration-ms')).toBe('1480');
    expect(blockE.attributes('data-optimal-cutoff-ms')).toBe('1480');
    expect(blockE.attributes('data-cn-tooltip')).toContain('占轴 1.48s（最佳衔接）· 完整收招 4.62s');

    // Dragging placed R with ZERO live cnHandoffGuides immediately renders 0ms static ruler (earliest+sustained at 20ms, safe at 1480ms) & micro-snaps!
    const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 148, clientY: 60 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 150, clientY: 55 })); // dist = 5.39px >= 4px, 2px from 1480ms (148px)
    await nextTick();
    const markers = wrapper.findAll('[data-testid="cn-handoff-marker"]');
    expect(markers).toHaveLength(2);
    expect(markers[0].attributes('data-handoff-glyphs')).toBe('earliest,sustained');
    expect(markers[1].attributes('data-handoff-kinds')).toBe('safe');
    expect(markers[1].attributes('data-snapped')).toBe('true');
    expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('1480');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    wrapper.unmount();
  });

  it('layers all handoff tags strictly above all stems/align-lines and staggers 0.5x narrow glyphs without shifting time anchor (FixRulerLayerAndNarrowGlyphs)', async () => {
    const actions = [
      {
        id: 'act-e',
        name: '星鸣技',
        timelineName: '星鸣技',
        shortName: 'E',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101012,
        inputSkillId: 10101012,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        startMs: 0,
        durationMs: 4620,
        displayDurationMs: 1480,
        mainLifecycle: { controlId: 10101012, formIndex: 0 },
        timing: { status: 'computed' },
      },
      {
        id: 'act-r',
        name: '星决技',
        timelineName: '星决技',
        shortName: 'R',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        inputSkillId: 10101013,
        actionKind: 'ultimate',
        inputActionKind: 'ultimate',
        startMs: 1480,
        durationMs: 7800,
        displayDurationMs: 5160,
        timing: { status: 'computed' },
      },
    ];
    // Narrow 0.5x trackWidth=360px on 30000ms -> 20ms=0.24px, 1480ms=17.76px (dx=17.52px >= 12px -> 2 separate markers whose glyphs collide horizontally!)
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        cnStaticHandoffCatalog: true,
        durationMs: 30000,
        snapMs: 20,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions,
        selectedActionId: 'act-r',
        selectedActionIds: ['act-r'],
        cnHandoffGuides: [],
      }),
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 360, bottom: 200, width: 360, height: 200, x: 0, y: 0, toJSON: () => ({}),
    });
    await nextTick();

    const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 18, clientY: 60 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 19, clientY: 54 })); // dist=6.08px >= 4px, snapped to 1480ms
    await nextTick();

    const markers = wrapper.findAll('[data-testid="cn-handoff-marker"]');
    expect(markers).toHaveLength(2);
    // Exact left% time anchors remain untouched
    expect(markers[0].attributes('style')).toContain('left: 0.066666');
    expect(markers[1].attributes('style')).toContain('left: 4.933333');
    // 20ms △‖ collides with the 0s cursor handle -> staggers cleanly to glyphRow=1 (top: 16px),
    // leaving 1480ms ◆ on glyphRow=0 (top: 3px) with zero vertical overlap!
    expect(markers[0].attributes('data-glyph-row')).toBe('1');
    expect(markers[1].attributes('data-glyph-row')).toBe('0');
    expect(markers[0].get('[data-handoff-layer="glyph"]').attributes('style')).toContain('top: 16px');
    expect(markers[0].get('[data-handoff-layer="stem"]').attributes('style')).toContain('top: 25px');
    // Align pill shifts right past Row 0 ◆ glyph box so it doesn't cover ◆
    const alignPillStyle = wrapper.get('[data-testid="cn-action-drag-align-line"] .cn-library-align-pill').attributes('style') || '';
    expect(alignPillStyle).toMatch(/left:\s*(1[0-9]|[2-9]\d)px/);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    wrapper.unmount();

    // Verify strict 3-layer CSS stacking: .cn-handoff-marker creates NO stacking context (z-index: auto),
    // and stem < glyph < tag strictly inside .cn-handoff-ruler (which is above .cn-library-align-line).
    const fs = await import('node:fs');
    const path = await import('node:path');
    const vueSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue'),
      'utf8'
    );
    expect(vueSource).toMatch(/\.cn-handoff-marker\s*\{[^}]*z-index:\s*auto/);
    expect(vueSource).not.toMatch(/\.cn-handoff-marker\.is-kind-(safe|earliest|sustained)\s*\{[^}]*z-index:/);
    const stemZ = Number(vueSource.match(/\.cn-handoff-stem\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    const safeStemZ = Number(vueSource.match(/\.cn-handoff-marker\.is-kind-safe \.cn-handoff-stem\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    const glyphZ = Number(vueSource.match(/\.cn-handoff-glyph\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    const tagZ = Number(vueSource.match(/\.cn-handoff-tag\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    expect(stemZ).toBeGreaterThan(0);
    expect(safeStemZ).toBeLessThan(glyphZ);
    expect(glyphZ).toBeLessThan(tagZ);
  });

  it('renders a non-blocking kill-time vertical line and badge on the elapsed axis with dual-basis tooltip (WireKillTimeAndPreKillDpsUI)', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        firstLethal: { elapsedMs: 3840, campaignMs: 2140 },
        clockBasis: 'elapsed',
      }),
    });
    await nextTick();

    const line = wrapper.get('[data-testid="cn-timeline-kill-line"]');
    const badge = wrapper.get('[data-testid="cn-timeline-kill-badge"]');
    expect(line.attributes('data-elapsed-ms')).toBe('3840');
    expect(line.attributes('style')).toContain('left: 12.8%');
    expect(badge.text()).toBe('击杀 3.84s');
    expect(line.attributes('data-cn-tooltip')).toContain('3.840s');
    expect(line.attributes('data-cn-tooltip')).toContain('2.140s');

    // Campaign basis keeps elapsedMs line position (same coordinate system as actions/curtains) while badge shows campaign time
    await wrapper.setProps({ clockBasis: 'campaign' });
    expect(line.attributes('style')).toContain('left: 12.8%');
    expect(badge.text()).toBe('击杀 2.14s');

    // Absent firstLethal renders no kill line
    await wrapper.setProps({ firstLethal: null });
    expect(wrapper.find('[data-testid="cn-timeline-kill-line"]').exists()).toBe(false);
    wrapper.unmount();

    // Verify CSS enforces pointer-events: none, splits stem below .action-block and badge above .action-block / below align & handoff layers
    const fs = await import('node:fs');
    const path = await import('node:path');
    const vueSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue'),
      'utf8'
    );
    expect(vueSource).toMatch(/\.cn-kill-time-line\s*\{[^}]*z-index:\s*auto/);
    expect(vueSource).toMatch(/\.cn-kill-time-line\s*\{[^}]*pointer-events:\s*none/);
    expect(vueSource).toMatch(/\.cn-kill-time-stem\s*\{[^}]*pointer-events:\s*none/);
    expect(vueSource).toMatch(/\.cn-kill-time-badge\s*\{[^}]*pointer-events:\s*none/);
    const stemZ = Number(vueSource.match(/\.cn-kill-time-stem\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    const actionBlockZ = Number(vueSource.match(/\.action-block\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    const badgeZ = Number(vueSource.match(/\.cn-kill-time-badge\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    const alignLineZ = Number(vueSource.match(/\.compact-planning \.cn-library-align-line\s*\{[^}]*z-index:\s*(\d+)/)?.[1]);
    expect(stemZ).toBeGreaterThan(0);
    expect(stemZ).toBeLessThan(actionBlockZ);
    expect(badgeZ).toBeGreaterThan(actionBlockZ);
    expect(badgeZ).toBeLessThan(alignLineZ);
  });

  it('flips or drops the kill-time badge away from the red timeline cursor handle without shifting the kill anchor (FixKillLineLayerAndContrast)', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        firstLethal: { elapsedMs: 7300, campaignMs: 5070 },
        clockBasis: 'campaign',
        cursorFrameIndex: 0,
      }),
    });
    await nextTick();

    const line = wrapper.get('[data-testid="cn-timeline-kill-line"]');
    const stem = wrapper.get('[data-testid="cn-timeline-kill-stem"]');
    const badge = wrapper.get('[data-testid="cn-timeline-kill-badge"]');
    expect(stem.exists()).toBe(true);
    expect(badge.text()).toBe('击杀 5.07s');
    const expectedLeft = `left: ${(7300 / 30000) * 100}%`;
    expect(line.attributes('style')).toContain(expectedLeft);
    expect(badge.attributes('data-badge-side')).toBe('right');
    expect(badge.attributes('data-badge-avoided')).toBe('none');
    expect(line.classes()).not.toContain('label-before');
    expect(line.classes()).not.toContain('badge-dropped');

    // Move red playhead cursor to 7.90s (inside default right-side badge box) -> flips cleanly to left side
    await wrapper.setProps({ cursorFrameIndex: Math.round(7.9 * 60) });
    await nextTick();
    expect(line.attributes('style')).toContain(expectedLeft);
    expect(badge.attributes('data-badge-side')).toBe('left');
    expect(badge.attributes('data-badge-avoided')).toBe('flip');
    expect(line.classes()).toContain('label-before');
    expect(line.classes()).not.toContain('badge-dropped');

    // Move red playhead cursor directly onto the kill line (7.30s) -> drops below the 14px cursor handle
    await wrapper.setProps({ cursorFrameIndex: Math.round(7.3 * 60) });
    await nextTick();
    expect(line.attributes('style')).toContain(expectedLeft);
    expect(badge.attributes('data-badge-avoided')).toBe('drop');
    expect(line.classes()).toContain('badge-dropped');

    wrapper.unmount();
  });

  it('opens the full operation-input list from the left legend button and restores focus on Esc (ImplCompactOperationAxis)', async () => {
    const actors = [
      { id: 'actor-a', characterId: 101010, name: '小玉' },
      { id: 'actor-b', characterId: 109002, name: '夏儿' },
    ];
    const actions = [
      { id: 'op-a1', type: 'skill', actionKind: 'normal-attack', name: 'A1', actorId: 'actor-a', startMs: 0, durationMs: 360 },
      { id: 'op-h1', type: 'skill', actionKind: 'charged-attack', name: '重击', actorId: 'actor-a', startMs: 1200, chargeDurationMs: 420, durationMs: 1120 },
      { id: 'op-e1', type: 'skill', actionKind: 'star-skill', name: '星鸣技', actorId: 'actor-a', startMs: 2600, durationMs: 1480 },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 15_000,
        actors,
        actions,
      }),
    });
    await nextTick();

    const legendBtn = wrapper.get('[data-testid="workbench-timeline-operation-legend"]');
    expect(legendBtn.text()).toBe('按键');
    expect(legendBtn.findAll('svg')).toHaveLength(3);

    await legendBtn.trigger('click');
    await nextTick();

    const popover = document.body.querySelector('[data-testid="workbench-timeline-operation-popover"]');
    expect(popover).toBeTruthy();
    const items = [...popover.querySelectorAll('[data-testid="workbench-timeline-operation-popover-item"]')];
    expect(items.map(el => el.getAttribute('data-action-id'))).toEqual(['op-a1', 'op-h1', 'op-e1']);

    // Esc closes popover and restores focus to legend button
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();
    expect(document.body.querySelector('[data-testid="workbench-timeline-operation-popover"]')).toBeNull();
    expect(document.activeElement).toBe(legendBtn.element);

    // Re-open and click an entry -> emits select-action
    await legendBtn.trigger('click');
    await nextTick();
    document.body.querySelectorAll('[data-testid="workbench-timeline-operation-popover-item"]')[2].click();
    await nextTick();
    expect(wrapper.emitted('select-action')?.at(-1)).toEqual(['op-e1']);

    wrapper.unmount();
  });

  it('keeps the operation axis locked at 26px/1 row on the very first drag frame when R@2000 moves onto E@0 and restores cleanly on Esc (FixCompactOperationAxisLiveState)', async () => {
    const actors = [{ id: 'actor-a', characterId: 101010, name: '小玉' }];
    const actions = [
      { id: 'act-e', type: 'skill', actionKind: 'star-skill', name: '星鸣技', actorId: 'actor-a', startMs: 0, durationMs: 1480 },
      { id: 'act-r', type: 'skill', actionKind: 'ultimate', name: '星决技', actorId: 'actor-a', startMs: 2000, durationMs: 1200 },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        snapMs: 20,
        durationMs: 30_000,
        actors,
        actions,
      }),
    });
    await nextTick();

    // 30s at 1x zoom => track width 720px (24px/s): E@0 is 0px, R@2000 is 48px => 1 row (26px)
    const lane = wrapper.get('[data-testid="workbench-timeline-lane"]');
    lane.element.getBoundingClientRect = () => createRect(0, 0, 720, 240);
    const axis = wrapper.get('[data-testid="workbench-timeline-operation-axis"]');
    expect(axis.attributes('data-row-count')).toBe('1');
    expect(axis.attributes('style')).toContain('height: 26px');

    // Start dragging R left by 38.4px (-1600ms -> 400ms, 9.6px < 15px from E@0):
    // First drag frame updates BOTH displayedActions and freezeHeight in the same tick!
    const actionR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
    actionR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 60, clientY: 40 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 21.6, clientY: 40 }));
    await nextTick();

    expect(axis.attributes('data-row-count')).toBe('1');
    expect(axis.attributes('style')).toContain('height: 26px');
    expect(wrapper.findAll('[data-testid="workbench-timeline-operation-cluster"]')).toHaveLength(1);

    // Esc cancels drag and restores individual R@2000ms on 1 row (26px)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();
    expect(axis.attributes('data-row-count')).toBe('1');
    expect(axis.attributes('style')).toContain('height: 26px');
    expect(wrapper.findAll('[data-testid="workbench-timeline-operation-cluster"]')).toHaveLength(0);
    expect(Number(wrapper.get('[data-input-action-id="act-r"]').attributes('data-start-ms'))).toBe(2000);

    wrapper.unmount();

    // Verify compact .timeline-scale removes the legacy 15px scrollbar gutter mismatch while keeping legacy unchanged
    const fs = await import('node:fs');
    const path = await import('node:path');
    const vueSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue'),
      'utf8'
    );
    expect(vueSource).toMatch(/\.compact-planning \.timeline-scale\s*\{[^}]*overflow-y:\s*hidden[^}]*scrollbar-gutter:\s*auto/);
    expect(vueSource).toMatch(/\.timeline-scale\s*\{[^}]*overflow-y:\s*scroll[^}]*scrollbar-gutter:\s*stable/);
  });

  it('hoists --cn-scale-right-gutter to the common ancestor of .timeline-scale and .cn-unified-hscroll (Part A)', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions: [],
      }),
    });
    await nextTick();
    const panel = wrapper.get('section.timeline-panel');
    const scale = wrapper.get('.timeline-scale');
    const hscroll = wrapper.get('[data-testid="cn-unified-hscroll"]');
    expect(panel.element.contains(scale.element)).toBe(true);
    expect(panel.element.contains(hscroll.element)).toBe(true);
    expect(panel.attributes('style')).toContain('--cn-scale-right-gutter:');
    expect(scale.attributes('style') ?? '').not.toContain('--cn-scale-right-gutter');
    wrapper.unmount();

    // Verify all horizontal sync participants (marks track + both curve rows) inherit --cn-scale-right-gutter
    const fs = await import('node:fs');
    const path = await import('node:path');
    const marksSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/features/workbench/CnTimelineMarksTrack.vue'), 'utf8');
    const curvesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/features/workbench/CnSyncResourceCurves.vue'), 'utf8');
    expect(marksSrc).toMatch(/\.cn-marks-track\s*\{[^}]*padding-right:\s*var\(--cn-scale-right-gutter,\s*0px\)/);
    expect(curvesSrc).toMatch(/\.cn-curve-row\s*\{[^}]*padding-right:\s*var\(--cn-scale-right-gutter,\s*0px\)/);
  });

  it('renders projected Xiaoyu form badges, narrow fallbacks, warning deduction, and never guesses without display (Part B)', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const actions = [
      {
        id: 'act-special-wide',
        name: '特殊重击',
        flavorName: '画扇春',
        timelineName: '特殊重击',
        shortName: 'H',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 0,
        durationMs: 2500,
        displayDurationMs: 2500,
        display: {
          familyName: '重击',
          variantName: '特殊重击',
          variantKey: 'special-heavy',
          badge: '特',
          rawName: '被动',
          evidence: { skillId: 10101042, controlId: 10101002, formIndex: 2 },
        },
      },
      {
        id: 'act-enh-special-mid',
        name: '强化特殊重击',
        flavorName: '画扇春',
        timelineName: '强化特殊重击',
        shortName: 'H',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 2800,
        durationMs: 1450,
        displayDurationMs: 1450,
        display: {
          familyName: '重击',
          variantName: '强化特殊重击',
          variantKey: 'enhanced-special-heavy',
          badge: '强特',
          rawName: '被动',
          evidence: { skillId: 10101043, controlId: 10101002, formIndex: 3 },
        },
      },
      {
        id: 'act-enh-normal-narrow',
        name: '强化普攻 3/3',
        flavorName: '画扇春',
        timelineName: '强化普攻 3/3',
        shortName: 'A',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 4500,
        durationMs: 800,
        displayDurationMs: 800,
        display: {
          familyName: '普攻',
          variantName: '强化普攻 3/3',
          variantKey: 'enhanced-normal',
          stage: 3,
          stageCount: 3,
          badge: '强3',
          rawName: '画扇春',
          evidence: { skillId: 10101003, controlId: 10101001, formIndex: 1 },
        },
      },
      {
        id: 'act-no-display-form-index',
        name: '重击',
        timelineName: '重击',
        shortName: 'H',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 5600,
        durationMs: 2500,
        displayDurationMs: 2500,
        formIndex: 2,
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        actors,
        actions,
      }),
    });
    await nextTick();
    // At default 1x (24px/s -> 240px/10s): 2500ms = 60px (wide >=44), 1450ms = 34.8px (mid 28..37), 800ms = 19.2px (narrow 10..33)
    const wide = wrapper.get('[data-action-id="act-special-wide"]');
    expect(wide.attributes('data-form-variant')).toBe('special-heavy');
    expect(wide.get('[data-testid="cn-action-form-badge"]').text()).toBe('特');
    expect(wide.get('[data-testid="cn-action-form-badge"]').classes()).toContain('is-outlined');
    expect(wide.text()).toContain('重击');
    expect(wide.attributes('data-cn-tooltip')).toContain('涂山小玉 · 特殊重击 · 画扇春');

    const mid = wrapper.get('[data-action-id="act-enh-special-mid"]');
    // ~33.6px available (28..37px tier) -> solid '特' + 'H'
    expect(mid.get('[data-testid="cn-action-form-badge"]').text()).toBe('特');
    expect(mid.get('[data-testid="cn-action-form-badge"]').classes()).toContain('is-solid');
    expect(mid.get('strong').text()).toBe('H');

    const narrow = wrapper.get('[data-action-id="act-enh-normal-narrow"]');
    // ~16px available (10..33px tier) -> 3 top-edge ticks + 'A', and hover title preserves 画扇春 even when rawName === flavorName
    expect(narrow.find('[data-testid="cn-action-form-badge"]').exists()).toBe(false);
    expect(narrow.findAll('.cn-form-top-tick')).toHaveLength(3);
    expect(narrow.get('strong').text()).toBe('A');
    expect(narrow.attributes('data-cn-tooltip')).toContain('涂山小玉 · 强化普攻 3/3 · 画扇春');

    // No action.display -> NEVER guesses badge from formIndex!
    const unprojected = wrapper.get('[data-action-id="act-no-display-form-index"]');
    expect(unprojected.attributes('data-form-variant')).toBe('');
    expect(unprojected.find('[data-testid="cn-action-form-badge"]').exists()).toBe(false);
    expect(unprojected.find('[data-testid="cn-action-form-topmark"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it('separates narrow form topmark below ! warning on 5.48px / 7.16px / 10.02px damage-interrupted blocks and beside ! on wider blocks (FixNarrowBlockTopmarkWarningOverlap)', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    // At 30s default 1x (24px/s -> 720px track) or 0.5x (12px/s -> 360px track):
    // Use 30s at 1x -> 24px/s: 230ms = 5.52px, 300ms = 7.2px, 417ms = 10.01px, 900ms = 21.6px (beside-warning)
    const actions = [
      {
        id: 'act-narrow-548',
        name: '特殊重击',
        flavorName: '画扇春',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 0,
        durationMs: 229,
        displayDurationMs: 229,
        timing: { status: 'computed' },
        completion: { status: 'damage-interrupted', label: '打断 · 少8次伤害' },
        display: {
          familyName: '重击',
          variantName: '特殊重击',
          variantKey: 'special-heavy',
          badge: '特',
          rawName: '被动',
        },
      },
      {
        id: 'act-narrow-716',
        name: '强化重击',
        flavorName: '画扇春',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 500,
        durationMs: 298,
        displayDurationMs: 298,
        timing: { status: 'computed' },
        completion: { status: 'damage-interrupted', label: '打断 · 少4次伤害' },
        display: {
          familyName: '重击',
          variantName: '强化重击',
          variantKey: 'enhanced-heavy',
          badge: '强',
          rawName: '被动',
        },
      },
      {
        id: 'act-narrow-1002',
        name: '强化重击',
        flavorName: '画扇春',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 1000,
        durationMs: 418,
        displayDurationMs: 418,
        timing: { status: 'computed' },
        completion: { status: 'damage-interrupted', label: '打断 · 少2次伤害' },
        display: {
          familyName: '重击',
          variantName: '强化重击',
          variantKey: 'enhanced-heavy',
          badge: '强',
          rawName: '被动',
        },
      },
      {
        id: 'act-mid-warn-beside',
        name: '强化特殊重击',
        flavorName: '画扇春',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 2000,
        durationMs: 920,
        displayDurationMs: 920,
        timing: { status: 'computed' },
        completion: { status: 'damage-interrupted', label: '打断 · 少1次伤害' },
        display: {
          familyName: '重击',
          variantName: '强化特殊重击',
          variantKey: 'enhanced-special-heavy',
          badge: '强特',
          rawName: '被动',
        },
      },
      {
        id: 'act-mid-warn-ticks',
        name: '强化普攻 3/3',
        flavorName: '画扇春',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 3500,
        durationMs: 920,
        displayDurationMs: 920,
        timing: { status: 'computed' },
        completion: { status: 'damage-interrupted', label: '打断 · 少1次伤害' },
        display: {
          familyName: '普攻',
          variantName: '强化普攻 3/3',
          variantKey: 'enhanced-normal',
          stage: 3,
          stageCount: 3,
          badge: '强3',
          rawName: '强化普攻3',
        },
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors,
        actions,
      }),
    });
    await nextTick();

    for (const [id, childSelector, expectedUltra] of [
      ['act-narrow-548', '.cn-form-top-dot', true],
      ['act-narrow-716', '.cn-form-top-bar', true],
      ['act-narrow-1002', '.cn-form-top-bar', false],
    ]) {
      const block = wrapper.get(`[data-action-id="${id}"]`);
      expect(block.find('[data-testid="cn-action-damage-warning"]').exists()).toBe(true);
      const topmark = block.get('[data-testid="cn-action-form-topmark"]');
      expect(topmark.attributes('data-topmark-placement')).toBe('below-warning');
      expect(topmark.classes()).toContain('is-below-warning');
      expect(topmark.classes().includes('is-ultra-narrow')).toBe(expectedUltra);
      expect(topmark.find(childSelector).exists()).toBe(true);
    }

    // Wider blocks with ! warning keep topmark in top-left beside-warning slot (right: 10px)
    const besideDotBar = wrapper.get('[data-action-id="act-mid-warn-beside"] [data-testid="cn-action-form-topmark"]');
    expect(besideDotBar.attributes('data-topmark-placement')).toBe('beside-warning');
    expect(besideDotBar.classes()).toContain('is-beside-warning');
    expect(besideDotBar.find('.cn-form-top-dot').exists()).toBe(true);
    expect(besideDotBar.find('.cn-form-top-bar').exists()).toBe(true);

    const besideTicks = wrapper.get('[data-action-id="act-mid-warn-ticks"] [data-testid="cn-action-form-topmark"]');
    expect(besideTicks.attributes('data-topmark-placement')).toBe('beside-warning');
    expect(besideTicks.findAll('.cn-form-top-tick')).toHaveLength(3);

    wrapper.unmount();

    // Verify CSS locks below-warning slot strictly below 12px warning line-height and prevents flex-shrink collapse
    const fs = await import('node:fs');
    const path = await import('node:path');
    const vueSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue'), 'utf8');
    expect(vueSrc).toMatch(/\.cn-action-form-topmark\.is-below-warning\s*\{[^}]*top:\s*14px/);
    expect(vueSrc).toMatch(/\.cn-action-form-topmark\.is-beside-warning\s*\{[^}]*right:\s*10px/);
    expect(vueSrc).toMatch(/\.cn-form-top-dot\s*\{[^}]*flex:\s*0\s+0\s+auto/);
    expect(vueSrc).toMatch(/\.cn-form-top-bar\s*\{[^}]*flex:\s*0\s+0\s+auto/);
  });

  it('layers drag origin above blocks, cursor stem behind block text, avoids cursor/drag obstacles on whole stance group, and gives 5.48px warning blocks high-contrast borderless sides (FixDesignSignoffBlockersR2)', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const actions = [
      {
        id: 'act-narrow-548-warn',
        name: '特殊重击',
        flavorName: '画扇春',
        type: 'skill',
        actorId: 'actor-101010',
        startMs: 0,
        durationMs: 229,
        displayDurationMs: 229,
        timing: { status: 'computed' },
        completion: { status: 'damage-interrupted', label: '打断 · 少8次伤害' },
        display: {
          familyName: '重击',
          variantName: '特殊重击',
          variantKey: 'special-heavy',
          badge: '特',
          rawName: '被动',
        },
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        cursorFrameIndex: 240, // 4000ms -> cursor handle sits right at start of stance bar [4000ms..14000ms]
        actors,
        actions,
        cnOverlayLayers: { buffs: true, internalBuffs: false, cooldowns: false, hits: false, marks: false },
        cnTimelineOverlays: {
          buffBars: [
            {
              id: 'buff:stance-avoid',
              targetKind: 'hero',
              targetId: 'actor-101010',
              category: 'self',
              elementId: 101010129,
              applicationId: 'app-avoid-1',
              isStance: true,
              label: '与君结缘',
              startMs: 4000,
              endMs: 14000,
              subRow: 0,
              stacks: 1,
            },
          ],
          enemyDebuffs: [],
          markTracks: [],
          cooldownBars: [],
        },
      }),
    });
    await nextTick();

    // 1) Compact cursor renders dedicated stem behind action blocks (z-index 1) + handle on top (z-index 11)
    expect(wrapper.find('[data-testid="workbench-timeline-frame-cursor-stem"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="workbench-timeline-frame-cursor-handle"]').exists()).toBe(true);

    // 2) Stance whole-group (态 + 与君结缘) shifts right past cursor handle (left > 0px, not pinned at 0px)
    const stanceContent = wrapper.get('[data-testid="cn-stance-content"]');
    const leftPx = Number.parseFloat(stanceContent.attributes('style')?.match(/left:\s*([\d.]+)px/u)?.[1] ?? '0');
    expect(leftPx).toBeGreaterThanOrEqual(8);
    expect(stanceContent.text()).toContain('态');
    expect(stanceContent.text()).toContain('与君结缘');

    // 3) 5.48px ultra-narrow warning block carries is-cn-ultra-narrow class
    const narrowWarn = wrapper.get('[data-action-id="act-narrow-548-warn"]');
    expect(narrowWarn.classes()).toContain('is-cn-ultra-narrow');
    expect(narrowWarn.classes()).toContain('cn-damage-interrupted');
    wrapper.unmount();

    // 4) CSS contract checks: flat stacking order without transform stacking context on cursor,
    //    kill-stem (1) < cursor-stem (2) < compact action-block (3) < drag-origin (5) < kill-badge (6) < align-line (7) < handoff-ruler (10) < cursor-handle (11),
    //    high-contrast drag-origin dashed border, AA+ ultra-narrow warning, and var(--body) lane-lv-subline (FixCursorStackingContextAndContrastR3)
    const fs = await import('node:fs');
    const path = await import('node:path');
    const vueSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue'), 'utf8');
    const laneHeaderSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/features/workbench/CnLaneHeaderControls.vue'), 'utf8');
    expect(vueSrc).toMatch(/\.compact-planning \.timeline-frame-cursor\s*\{[^}]*z-index:\s*auto;[^}]*transform:\s*none;[^}]*margin-left:\s*-0\.5px;/);
    expect(vueSrc).toMatch(/\.cn-kill-time-stem\s*\{[^}]*z-index:\s*1;/);
    expect(vueSrc).toMatch(/\.compact-planning \.timeline-frame-cursor-stem\s*\{[^}]*z-index:\s*2;/);
    expect(vueSrc).toMatch(/\.compact-planning \.action-block,\s*\r?\n\.compact-planning \.action-block\.cn-source-action\s*\{[^}]*z-index:\s*3;/);
    expect(vueSrc).toMatch(/\.cn-action-drag-origin\s*\{[^}]*z-index:\s*5;[^}]*border:\s*1\.5px dashed var\(--body[^)]*\);[^}]*opacity:\s*1;/);
    expect(vueSrc).toMatch(/\.cn-kill-time-badge\s*\{[^}]*z-index:\s*6;/);
    expect(vueSrc).toMatch(/\.cn-library-align-line\s*\{[^}]*z-index:\s*7;/);
    expect(vueSrc).toMatch(/\.cn-handoff-ruler\s*\{[^}]*z-index:\s*10;/);
    expect(vueSrc).toMatch(/\.compact-planning \.timeline-frame-cursor-handle\s*\{[^}]*z-index:\s*11;/);
    expect(vueSrc).toMatch(/\.compact-planning \.action-block\.cn-damage-interrupted\.is-cn-ultra-narrow\s*\{[^}]*border-left-width:\s*0[^}]*border-right-width:\s*0/);
    expect(vueSrc).toMatch(/\.compact-planning \.action-block\.cn-damage-interrupted\.is-cn-ultra-narrow \.cn-damage-warning\s*\{[^}]*color:\s*#7d1619/);
    expect(vueSrc).toMatch(/:global\(\[data-theme='dark'\] \.timeline-panel\.compact-planning \.action-block\.cn-damage-interrupted\.is-cn-ultra-narrow \.cn-damage-warning\)\s*\{[^}]*color:\s*#ff9f98/);
    expect(laneHeaderSrc).toMatch(/\.lane-lv-subline\s*\{[^}]*color:\s*var\(--body\);/);
  });

  it('pins 与君结缘 stance bar to row 0 before truncation, exposes clickable +N overflow, and draws 2px seam on re-apply (Part C)', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        actors,
        actions: [],
        cnOverlayLayers: { buffs: true, internalBuffs: false, cooldowns: false, hits: false, marks: false },
        cnStanceWindows: [
          {
            actorId: 'actor-101010',
            characterId: 101010,
            elementId: 101010129,
            applicationId: 'app-st-1',
            actionId: 'act-r1',
            startMs: 1000,
            endMs: 4000,
            rawEndMs: 4000,
            reason: 'dispel',
            label: '与君结缘',
          },
          {
            actorId: 'actor-101010',
            characterId: 101010,
            elementId: 101010129,
            applicationId: 'app-st-2',
            actionId: 'act-r2',
            startMs: 4000,
            endMs: 10000,
            rawEndMs: 12000,
            reason: 'observation-end',
            label: '与君结缘',
          },
        ],
        cnTimelineOverlays: {
          buffBars: [
            {
              id: 'buff:reg-1',
              targetKind: 'hero',
              targetId: 'actor-101010',
              category: 'self',
              label: '普通攻击增伤',
              startMs: 1000,
              endMs: 5000,
              subRow: 0,
              stacks: 1,
            },
            {
              id: 'buff:overlimit',
              targetKind: 'hero',
              targetId: 'actor-101010',
              category: 'self',
              label: '结缘超限强度',
              startMs: 1000,
              endMs: 5000,
              subRow: 1,
              stacks: 1,
            },
            {
              id: 'buff:stance-1',
              targetKind: 'hero',
              targetId: 'actor-101010',
              category: 'self',
              elementId: 101010129,
              applicationId: 'app-st-1',
              isStance: true,
              label: '与君结缘',
              startMs: 1000,
              endMs: 4000,
              subRow: 3, // Would be truncated if not re-packed!
              stacks: 1,
            },
            {
              id: 'buff:stance-2',
              targetKind: 'hero',
              targetId: 'actor-101010',
              category: 'self',
              elementId: 101010129,
              applicationId: 'app-st-2',
              isStance: true,
              label: '与君结缘',
              startMs: 4000,
              endMs: 10000,
              subRow: 4,
              stacks: 1,
            },
          ],
          enemyDebuffs: [],
          markTracks: [],
          cooldownBars: [],
        },
      }),
    });
    await nextTick();

    // Both 与君结缘 bars appear on subRow 0 with visual seam between adjacent segments
    const stanceBars = wrapper.findAll('[data-testid="cn-timeline-stance-bar"]');
    expect(stanceBars).toHaveLength(2);
    expect(stanceBars[0].attributes('data-sub-row')).toBe('0');
    expect(stanceBars[0].attributes('data-end-reason')).toBe('dispel');
    expect(stanceBars[0].attributes('data-visual-seam')).toBe('true');
    expect(stanceBars[1].attributes('data-sub-row')).toBe('0');
    expect(stanceBars[1].attributes('data-end-reason')).toBe('observation-end');
    expect(stanceBars[1].attributes('data-visual-seam')).toBe('true');
    expect(stanceBars[1].attributes('data-cn-tooltip')).toContain('原计划结束 12.000 秒');

    // 结缘超限强度 wins subRow 1 while 普通攻击增伤 goes to clickable +1 overflow
    const regularBars = wrapper.findAll('[data-testid="cn-timeline-buff-bar"]');
    expect(regularBars).toHaveLength(1);
    expect(regularBars[0].attributes('data-buff-id')).toBe('buff:overlimit');
    expect(regularBars[0].attributes('data-sub-row')).toBe('1');

    const overflowBtn = wrapper.get('[data-testid="cn-timeline-buff-overflow"]');
    expect(overflowBtn.text().trim()).toBe('+1');
    await overflowBtn.trigger('click');
    const overflowItems = wrapper.findAll('[data-testid="cn-timeline-buff-overflow-item"]');
    expect(overflowItems).toHaveLength(1);
    expect(overflowItems[0].text()).toContain('普通攻击增伤');
    await overflowItems[0].trigger('click');
    expect(wrapper.emitted('select-focus-item')?.at(-1)?.[0]).toMatchObject({
      kind: 'buff',
      id: 'buff:reg-1',
    });

    wrapper.unmount();
  });

  it('retains 特+H badge on 33.6px interrupted special-heavy, staggers ◆ glyph below colliding cursor handle, and insets drag-origin 1px from left (ImplTooltipWarningCardAndDragMicroFix)', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const actions = [
      {
        id: 'act-e-prev',
        name: '星鸣技',
        timelineName: '星鸣技',
        shortName: 'E',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101012,
        inputSkillId: 10101012,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        startMs: 0,
        durationMs: 4620,
        displayDurationMs: 1480,
        mainLifecycle: { controlId: 10101012, formIndex: 0 },
        timing: { status: 'computed' },
      },
      {
        id: 'act-sh-336-warn',
        name: '特殊重击',
        flavorName: '画扇春',
        timelineName: '特殊重击',
        shortName: 'H',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101042,
        inputSkillId: 10101010,
        actionKind: 'charged-attack',
        inputActionKind: 'charged-attack',
        startMs: 6020,
        durationMs: 4660,
        displayDurationMs: 1120,
        timing: { status: 'computed' },
        completion: { status: 'damage-interrupted', label: '打断 · 确认丢失 2 段伤害', confirmedMissingCount: 2 },
        display: {
          familyName: '重击',
          variantName: '特殊重击',
          variantKey: 'special-heavy',
          badge: '特',
          rawName: '画扇春',
        },
      },
      {
        id: 'act-r-drag',
        name: '星决技',
        timelineName: '星决技',
        shortName: 'R',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        inputSkillId: 10101013,
        actionKind: 'ultimate',
        inputActionKind: 'ultimate',
        startMs: 1480,
        durationMs: 7800,
        displayDurationMs: 5160,
        timing: { status: 'computed' },
      },
    ];
    // 30000ms at trackWidth=900px (1.25x): 1120ms -> 33.6px; cursor at 1480ms (89F -> x=44.5px) overlaps ◆ at 1480ms (x=44.4px)
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        cnStaticHandoffCatalog: true,
        durationMs: 30000,
        snapMs: 20,
        cursorFrameIndex: Math.round((1480 / 1000) * 60),
        actors,
        actions,
        selectedActionId: 'act-r-drag',
        selectedActionIds: ['act-r-drag'],
        cnHandoffGuides: [],
      }),
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 900, bottom: 200, width: 900, height: 200, x: 0, y: 0, toJSON: () => ({}),
    });
    await wrapper.get('[data-testid="workbench-timeline-zoom-input"]').setValue('1.25');
    await nextTick();

    // 1) Compact 33.6px interrupted special-heavy keeps '特' badge + 'H' + '!' (not swallowed to plain H)
    const shBlock = wrapper.get('[data-action-id="act-sh-336-warn"]');
    expect(shBlock.find('[data-testid="cn-action-damage-warning"]').exists()).toBe(true);
    expect(shBlock.get('[data-testid="cn-action-form-badge"]').text()).toBe('特');
    expect(shBlock.get('strong').text()).toBe('H');
    // Compact warning block typography gives H unclipped width beside 特 and !
    const fsCheck = await import('node:fs');
    const pathCheck = await import('node:path');
    const previewSfc = fsCheck.readFileSync(pathCheck.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue'), 'utf8');
    expect(previewSfc).toMatch(/\.compact-planning \.action-block\.has-cn-damage-warning \.action-block-copy\s*\{[^}]*padding:\s*0 6px 0 1px;/);
    expect(previewSfc).toMatch(/\.compact-planning \.action-block\.has-cn-damage-warning \.action-block-copy strong\s*\{[^}]*flex:\s*0 0 auto;[^}]*font-size:\s*10\.5px;/);
    // Zero native title on block, warning, and lane header
    expect(shBlock.attributes('title')).toBeUndefined();
    expect(shBlock.get('[data-testid="cn-action-damage-warning"]').attributes('title')).toBeUndefined();
    expect(shBlock.get('[data-testid="cn-action-damage-warning"]').attributes('data-cn-tooltip')).toContain('确认丢失 2 段伤害');
    expect(wrapper.findAll('[data-testid="workbench-timeline-lane-label"]').every(l => l.attributes('title') === undefined)).toBe(true);

    // 2) Drag act-r-drag while cursor handle sits directly on 1480ms ◆ -> ◆ staggers to glyphRow=1 & drag-origin insets 1px from left
    const blockR = wrapper.get('[data-action-id="act-r-drag"]');
    blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 60, clientY: 60 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 80, clientY: 60 }));
    await nextTick();

    const safeMarker = wrapper.findAll('[data-testid="cn-handoff-marker"]').find(m => (m.attributes('data-handoff-kinds') || '').includes('safe'));
    expect(safeMarker).toBeTruthy();
    expect(safeMarker.attributes('style')).toContain('left: 4.933333');
    expect(safeMarker.attributes('data-glyph-row')).toBe('1');
    expect(safeMarker.get('[data-handoff-layer="glyph"]').attributes('style')).toContain('top: 16px');

    const originStyle = wrapper.get('[data-testid="cn-action-drag-origin"]').attributes('style') || '';
    expect(originStyle).toContain('left: calc(');
    expect(originStyle).toContain('+ 1px)');
    expect(originStyle).toContain('- 1px)');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();

    // 3) Even when Buff layer is hidden (laneActionTop = 16px standard / 12px compact < 33px),
    //    colliding safe ◆ still staggers to glyphRow=1 (top: 16px) so it never overlaps the 14px cursor handle
    for (const density of ['standard', 'compact']) {
      await wrapper.setProps({
        cnTrackDensity: density,
        cnOverlayLayers: { buffs: false, internalBuffs: false, cooldowns: true, hits: true, marks: true },
      });
      await nextTick();
      blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 60, clientY: 60 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 65, clientY: 60 }));
      await nextTick();
      const hiddenBuffSafe = wrapper.findAll('[data-testid="cn-handoff-marker"]').find(m => (m.attributes('data-handoff-kinds') || '').includes('safe'));
      expect(hiddenBuffSafe).toBeTruthy();
      expect(hiddenBuffSafe.attributes('style')).toContain('left: 4.933333');
      expect(hiddenBuffSafe.attributes('data-glyph-row')).toBe('1');
      expect(hiddenBuffSafe.get('[data-handoff-layer="glyph"]').attributes('style')).toContain('top: 16px');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    }

    wrapper.unmount();
  });

  it('shows live cursor 缘结值 pill only for registered heroes and validates centered modal draft strictly (Part D)', async () => {
    const host = document.createElement('div');
    host.setAttribute('data-theme', 'light');
    document.body.appendChild(host);
    const wrapper = mount(TimelineGridPreview, {
      attachTo: host,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        cursorFrameIndex: 0,
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '涂山小玉', slotIndex: 0 },
          { id: 'actor-112002', characterId: 112002, name: '艾妮丝', slotIndex: 1 },
        ],
        actions: [],
        cnLaneHeaders: [
          {
            slotIndex: 0,
            characterId: 101010,
            characterName: '涂山小玉',
            level: 100,
            grade: 6,
            initialEnergy: 100,
            maxEnergy: 100,
            specialResources: [{ elementId: 101010115, name: '缘结值', min: 0, capacity: 100, initial: 20 }],
            equipmentSlots: [],
          },
          {
            slotIndex: 1,
            characterId: 112002,
            characterName: '艾妮丝',
            level: 100,
            grade: 0,
            initialEnergy: 50,
            maxEnergy: 100,
            specialResources: [],
            equipmentSlots: [],
          },
        ],
        cnSpecialResourceCurves: [
          {
            actorId: 'actor-101010',
            characterId: 101010,
            elementId: 101010115,
            name: '缘结值',
            min: 0,
            capacity: 100,
            initial: 20,
            finalValue: 100,
            points: [
              { timeMs: 0, value: 20 },
              { timeMs: 1000, value: 65 },
              { timeMs: 3000, value: 100 },
            ],
            samples: [],
          },
        ],
        cnSpecialResourceIsBaseline: false,
      }),
    });
    await nextTick();

    // Registered Xiaoyu renders pill; unregistered Anise does NOT
    const pills = wrapper.findAll('[data-testid="cn-lane-special-resource"]');
    expect(pills).toHaveLength(1);
    expect(pills[0].text()).toContain('缘结值 20/100');

    // Moving cursor updates live readout via readCnSpecialResourceCurveAt (full solid fill at 100)
    await wrapper.setProps({ cursorFrameIndex: 180 }); // 3000ms
    await nextTick();
    expect(pills[0].text()).toContain('缘结值 100/100');
    expect(pills[0].classes()).toContain('is-full');

    // Open centered modal & verify theme sync + hint
    await pills[0].trigger('click');
    await nextTick();
    const dialog = document.body.querySelector('[data-testid="cn-special-resource-dialog"]');
    const backdrop = document.body.querySelector('[data-testid="cn-special-resource-backdrop"]');
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('涂山小玉 · 初始缘结值');
    expect(dialog.querySelector('[data-testid="cn-special-resource-hint"]').textContent).toContain('满值不代表已进入与君结缘');
    expect(backdrop.getAttribute('data-theme')).toBe('light');

    // Live theme switch updates Teleport modal theme
    host.setAttribute('data-theme', 'dark');
    await nextTick();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(backdrop.getAttribute('data-theme')).toBe('dark');

    // Strict validation: empty, decimal, and out-of-range block Confirm with inline error
    const numInput = dialog.querySelector('[data-testid="cn-special-resource-input"]');
    const confirmBtn = dialog.querySelector('[data-testid="cn-special-resource-confirm"]');
    for (const bad of ['', '12.5', '105', '-1']) {
      numInput.value = bad;
      numInput.dispatchEvent(new Event('input', { bubbles: true }));
      await nextTick();
      confirmBtn.click();
      await nextTick();
      expect(dialog.querySelector('[data-testid="cn-special-resource-error"]')).not.toBeNull();
      expect(wrapper.emitted('update-cn-special-resource')).toBeUndefined();
    }

    // Enter on Cancel button MUST NOT be intercepted by dialog container to commit draft
    numInput.value = '50';
    numInput.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    const cancelBtn = dialog.querySelector('[data-testid="cn-special-resource-cancel"]');
    const cancelEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    cancelBtn.dispatchEvent(cancelEnter);
    await nextTick();
    expect(cancelEnter.defaultPrevented).toBe(false);
    expect(wrapper.emitted('update-cn-special-resource')).toBeUndefined();
    cancelBtn.click();
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-special-resource-dialog"]')).toBeNull();
    expect(wrapper.emitted('update-cn-special-resource')).toBeUndefined();

    // Reopen -> Enter on numeric input commits once and closes modal
    await wrapper.get('[data-testid="cn-lane-special-resource"]').trigger('click');
    await nextTick();
    const dialog2 = document.body.querySelector('[data-testid="cn-special-resource-dialog"]');
    const numInput2 = dialog2.querySelector('[data-testid="cn-special-resource-input"]');
    numInput2.value = '60';
    numInput2.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    numInput2.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await nextTick();
    expect(wrapper.emitted('update-cn-special-resource')).toEqual([
      [{ characterId: 101010, elementId: 101010115, value: 60 }],
    ]);
    expect(document.body.querySelector('[data-testid="cn-special-resource-dialog"]')).toBeNull();

    // Read-only in recovered replay (cnEnergyDisabled=true) blocks opening modal
    await wrapper.setProps({ cnEnergyDisabled: true });
    await nextTick();
    await wrapper.get('[data-testid="cn-lane-special-resource"]').trigger('click');
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-special-resource-dialog"]')).toBeNull();

    wrapper.unmount();
    host.remove();
  });

  it('updates floating drag ghost and block form badge at 0ms when dragging an existing Xiaoyu heavy into and out of the E static derivation window (WireStaticDerivedPreviewAndWorkerLane)', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const actions = [
      {
        id: 'act-e',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101012,
        inputSkillId: 10101012,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        name: '星鸣技',
        timelineName: '星鸣技',
        shortName: 'E',
        startMs: 0,
        durationMs: 4620,
        displayDurationMs: 1480,
        displayNaturalDurationMs: 1480,
        timing: { status: 'computed' },
      },
      {
        id: 'act-h',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101042,
        inputSkillId: 10101010,
        actionKind: 'charged-attack',
        inputActionKind: 'charged-attack',
        name: '特殊重击',
        timelineName: '特殊重击',
        shortName: 'H',
        display: {
          familyName: '重击',
          variantName: '特殊重击',
          variantKey: 'special-heavy',
          badge: '特',
        },
        startMs: 1740,
        durationMs: 4660,
        displayDurationMs: 4660,
        displayNaturalDurationMs: 4660,
        timing: { status: 'computed' },
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: host,
      props: {
        ...createTimelineProps({
          actors,
          actions,
        }),
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        snapMs: 20,
        cnStaticHandoffCatalog: true,
      },
    });
    try {
      await nextTick();
      const trackEl = wrapper.get('[data-testid="workbench-timeline-lane"]').element;
      trackEl.getBoundingClientRect = () => createRect(0, 100, 1000, 94);
      const rowEl = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]').element;
      rowEl.getBoundingClientRect = () => createRect(0, 100, 1000, 94);

      const hBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-h"]');
      expect(hBlock.get('[data-testid="cn-action-form-badge"]').text()).toBe('特');

      // Drag settled special-heavy H from 1740ms (174px) right to 2500ms (250px, outside 1740..2400ms window)
      hBlock.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 174, clientY: 130 }));
      window.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 250, clientY: 130, altKey: true }));
      await nextTick();

      const ghostOut = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      expect(ghostOut).not.toBeNull();
      expect(ghostOut.querySelector('[data-testid="cn-action-drag-ghost-form-badge"]')).toBeNull();
      expect(ghostOut.querySelector('.cn-action-drag-ghost-name')?.textContent?.trim()).toBe('重击');
      expect(hBlock.find('[data-testid="cn-action-form-badge"]').exists()).toBe(false);

      // Drag back left to 2000ms (200px, inside 1740..2400ms window) -> 0ms restores 特 / 特殊重击
      window.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 200, clientY: 130, altKey: true }));
      await nextTick();

      const ghostIn = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      expect(ghostIn.querySelector('[data-testid="cn-action-drag-ghost-form-badge"]')?.textContent?.trim()).toBe('特');
      expect(ghostIn.querySelector('.cn-action-drag-ghost-name')?.textContent?.trim()).toBe('特殊重击');
      expect(hBlock.attributes('data-form-variant')).toBe('special-heavy');
      expect(Number(hBlock.attributes('data-display-duration-ms'))).toBe(900);
      expect(
        hBlock.find('[data-testid="cn-action-form-badge"]').exists() ||
        hBlock.find('[data-testid="cn-action-form-topmark"].is-dot').exists()
      ).toBe(true);

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-action-drag-ghost"]')).toBeNull();
    } finally {
      wrapper.unmount();
      host.remove();
    }
  });

  it('filters internalControl enemy debuffs by default, guards 26.94-30px unwarned blocks from badge clipping while keeping 33.08px warned 特+H+!, and removes native title from CD/mark bars (FilterEnemyInternalDebuffsAndFinishNits)', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    // At 1x (24px/s): 1122.5ms = 26.94px, 1250ms = 30.0px, 1378.333ms = 33.08px
    const actions = [
      {
        id: 'act-sh-2694',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101042,
        name: '特殊重击',
        timelineName: '特殊重击',
        shortName: 'H',
        display: { familyName: '重击', variantName: '特殊重击', variantKey: 'special-heavy', badge: '特' },
        startMs: 0,
        durationMs: 1122.5,
        displayDurationMs: 1122.5,
        timing: { status: 'computed' },
      },
      {
        id: 'act-en-2694',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101001,
        name: '强化普攻 1/3',
        timelineName: '强化普攻 1/3',
        shortName: 'A',
        display: { familyName: '普攻', variantName: '强化普攻 1/3', variantKey: 'enhanced-normal', stage: 1, stageCount: 3, badge: '强1' },
        startMs: 1500,
        durationMs: 1122.5,
        displayDurationMs: 1122.5,
        timing: { status: 'computed' },
      },
      {
        id: 'act-en-3000',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101002,
        name: '强化普攻 2/3',
        timelineName: '强化普攻 2/3',
        shortName: 'A',
        display: { familyName: '普攻', variantName: '强化普攻 2/3', variantKey: 'enhanced-normal', stage: 2, stageCount: 3, badge: '强2' },
        startMs: 3000,
        durationMs: 1250,
        displayDurationMs: 1250,
        timing: { status: 'computed' },
      },
      {
        id: 'act-sh-3308-warn',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101042,
        name: '特殊重击',
        timelineName: '特殊重击',
        shortName: 'H',
        display: { familyName: '重击', variantName: '特殊重击', variantKey: 'special-heavy', badge: '特' },
        startMs: 4600,
        durationMs: 1378.333,
        displayDurationMs: 1378.333,
        timing: { status: 'computed' },
        completion: { status: 'damage-interrupted', label: '打断 · 少 2 次伤害' },
      },
    ];
    const cnTimelineOverlays = {
      buffBars: [],
      cooldownBars: [
        {
          id: 'cd-1',
          actorId: 'actor-101010',
          actionId: 'act-sh-2694',
          skillName: '落花影',
          startMs: 0,
          readyMs: 4000,
          baseEndMs: 6000,
          modifications: [{ timeMs: 1500, deltaMs: -2000, reason: '星魂减冷' }],
        },
      ],
      markTracks: [
        {
          elementId: 150,
          name: '火印',
          segments: [{ id: 'mk-1', elementId: 150, startMs: 200, endMs: 2400, stacks: 1 }],
        },
      ],
      enemyDebuffs: [
        { id: 'deb-od-wind', label: '风属性overdrive', startMs: 0, endMs: 5000, isDebuff: true, isInternalControl: true },
        { id: 'deb-od-light', label: '光属性overdrive', startMs: 1000, endMs: 6000, isDebuff: true, isInternalControl: true },
        { id: 'deb-def-down', label: '减防 -20%', startMs: 500, endMs: 4500, isDebuff: true, isInternalControl: false },
      ],
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        actors,
        actions,
        cnTimelineOverlays,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, internalBuffs: false },
      }),
    });
    try {
      await nextTick();
      // 1) P1: Default enemyDebuffs filters out isInternalControl=true overdrive items
      const marksTrack = wrapper.get('[data-testid="cn-timeline-marks-track"]');
      const defaultDebuffBars = marksTrack.findAll('[data-testid="cn-timeline-buff-bar"]');
      expect(defaultDebuffBars).toHaveLength(1);
      expect(defaultDebuffBars[0].text()).toContain('减防 -20%');

      await wrapper.setProps({
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, internalBuffs: true },
      });
      await nextTick();
      expect(marksTrack.findAll('[data-testid="cn-timeline-buff-bar"]')).toHaveLength(3);

      // 2) P2: Medium-width unwarned blocks (26.94px, 30px) degrade to topmark + unclipped H/A; 33.08px warned retains 特 + H + !
      const sh26 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-sh-2694"]');
      expect(sh26.find('[data-testid="cn-action-form-badge"]').exists()).toBe(false);
      expect(sh26.find('[data-testid="cn-action-form-topmark"].is-dot').exists()).toBe(true);
      expect(sh26.get('strong').text()).toBe('H');

      const en26 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-en-2694"]');
      expect(en26.find('[data-testid="cn-action-form-badge"]').exists()).toBe(false);
      expect(en26.findAll('.cn-form-top-tick')).toHaveLength(1);
      expect(en26.get('strong').text()).toBe('A');

      const en30 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-en-3000"]');
      expect(en30.find('[data-testid="cn-action-form-badge"]').exists()).toBe(false);
      expect(en30.findAll('.cn-form-top-tick')).toHaveLength(2);
      expect(en30.get('strong').text()).toBe('A');

      const sh33Warn = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-sh-3308-warn"]');
      expect(sh33Warn.get('[data-testid="cn-action-form-badge"]').text()).toBe('特');
      expect(sh33Warn.get('strong').text()).toBe('H');
      expect(sh33Warn.get('[data-testid="cn-action-damage-warning"]').text()).toBe('!');

      // 3) P2: CD rail & mark segments use data-cn-tooltip and zero native title attributes
      for (const selector of [
        '[data-testid="cn-timeline-cooldown-bar"]',
        '[data-testid="cn-cd-saved-tail"]',
        '[data-testid="cn-cd-mod-dot"]',
        '[data-testid="cn-mark-segment"]',
      ]) {
        const el = wrapper.get(selector);
        expect(el.attributes('title')).toBeUndefined();
        expect(el.attributes('data-cn-tooltip')).toBeTruthy();
      }
    } finally {
      wrapper.unmount();
    }
  });

  it('preserves user zoom across planningContextKey edits, resets only on zoomResetKey change, clears sticky Alt on move/blur, and staggers 0s sustained ‖ glyph below cursor handle (FixZoomResetTo125AndTwoNits)', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const actions = [
      {
        id: 'act-e',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101012,
        inputSkillId: 10101012,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        name: '星鸣技',
        timelineName: '星鸣技',
        shortName: 'E',
        startMs: 0,
        durationMs: 4620,
        displayDurationMs: 1480,
        timing: { status: 'computed' },
      },
      {
        id: 'act-r',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        inputSkillId: 10101013,
        actionKind: 'ultimate',
        inputActionKind: 'ultimate',
        name: '星决技',
        timelineName: '星决技',
        shortName: 'R',
        startMs: 1480,
        durationMs: 7800,
        displayDurationMs: 5160,
        timing: { status: 'computed' },
      },
    ];
    const sustainedAt20Guide = {
      sourceSnapshotId: 'cn-public-beta-3217420',
      prefixKey: 'prefix-e',
      actorId: 'actor-101010',
      actionId: 'act-e',
      anchorMs: null,
      next: { actorId: 'actor-101010', inputType: 4, skillId: 10101013, gesture: 'tap' },
      nextActionKey: '["actor-101010",4,10101013,null,null,"tap",null]',
      naturalStopMs: 4620,
      earliest: null,
      sustained: { inputAtMs: 20, effectiveAtMs: 20, gesture: 'buffer', evidence: 'replayed', route: 'stop' },
      safe: { inputAtMs: 1480, effectiveAtMs: 1480, evidence: 'replayed', route: 'stop' },
      status: 'verified',
      reasons: [],
      missingHitKeys: [],
      tailContinues: true,
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: host,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        snapMs: 20,
        cursorFrameIndex: 0,
        planningContextKey: 'scenario-1:edit-1',
        zoomResetKey: 'scenario-1',
        actors,
        actions,
        selectedActionId: 'act-r',
        selectedActionIds: ['act-r'],
        cnHandoffGuides: [sustainedAt20Guide],
        cnHandoffPrefixKey: 'prefix-e',
      }),
    });
    try {
      await nextTick();
      const zoomInput = wrapper.get('[data-testid="workbench-timeline-zoom-input"]');
      await zoomInput.setValue('2.25');
      await nextTick();
      expect(Number(zoomInput.element.value)).toBe(2.25);

      // 1) Repeated planningContextKey edits (add/drag/delete action) AND duration change MUST preserve 2.25x zoom
      await wrapper.setProps({ planningContextKey: 'scenario-1:edit-2' });
      await nextTick();
      expect(Number(zoomInput.element.value)).toBe(2.25);

      await wrapper.setProps({ planningContextKey: 'scenario-1:edit-3', durationMs: 45000 });
      await nextTick();
      expect(Number(zoomInput.element.value)).toBe(2.25);

      // Switching scenario (zoomResetKey change) resets zoom back to compact fit zoom
      await wrapper.setProps({ zoomResetKey: 'scenario-2', planningContextKey: 'scenario-2:edit-1', durationMs: 30000 });
      await nextTick();
      expect(Number(zoomInput.element.value)).not.toBe(2.25);

      // 2) 0s cursor handle collides with 20ms sustained-only ‖ marker -> staggers ‖ to glyphRow=1 (top: 16px) keeping exact left%
      const trackEl = wrapper.get('[data-testid="workbench-timeline-lane"]').element;
      trackEl.getBoundingClientRect = () => createRect(0, 100, 900, 94);
      const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r"]');
      blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 44, clientY: 130 }));
      window.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 54, clientY: 130, altKey: true }));
      await nextTick();

      const sustainedMarker = wrapper.findAll('[data-testid="cn-handoff-marker"]').find(m =>
        m.find('[data-handoff-glyph-kind="sustained"]').exists()
      );
      expect(sustainedMarker).toBeTruthy();
      expect(sustainedMarker.attributes('data-glyph-row')).toBe('1');
      expect(sustainedMarker.attributes('style')).toContain('left: 0.066666');
      expect(sustainedMarker.get('[data-handoff-layer="glyph"]').attributes('style')).toContain('top: 16px');

      // 3) Alt is active during altKey:true move, immediately clears on next pointermove with altKey:false (no sticky Alt), and blur cancels drag cleanly
      expect(document.body.querySelector('[data-testid="cn-action-drag-ghost"]')?.textContent).toContain('Alt 已解除磁吸');
      window.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 60, clientY: 130, altKey: false }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-action-drag-ghost"]')?.textContent).not.toContain('Alt 已解除磁吸');
      window.dispatchEvent(new Event('blur'));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-action-drag-ghost"]')).toBeNull();
    } finally {
      wrapper.unmount();
      host.remove();
    }
  });

  it('omits .cn-timing-pending and legacy pending/waiting copy for static-estimated blocks in compactPlanning while preserving legacy non-compact behavior (StaticFirstPlanningNoTimelineWait)', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const pendingStaticAction = {
      id: 'act-static-h',
      type: 'skill',
      actorId: 'actor-101010',
      actorCharacterId: 101010,
      skillId: 10101042,
      inputSkillId: 10101010,
      actionKind: 'charged-attack',
      name: '特殊重击',
      timelineName: '特殊重击',
      shortName: 'H',
      display: { familyName: '重击', variantName: '特殊重击', variantKey: 'special-heavy', badge: '特' },
      provisionalDerived: true,
      startMs: 1740,
      durationMs: 0,
      displayDurationMs: 900,
      optimalDisplayCutoffMs: 900,
      optimalDisplayNaturalDurationMs: 4660,
      timing: { status: 'pending' },
      note: '等待核心计算实际占轴',
    };
    const compactWrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        actors,
        actions: [pendingStaticAction],
      }),
    });
    try {
      await nextTick();
      const block = compactWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-static-h"]');
      expect(block.classes()).not.toContain('cn-timing-pending');
      const tip = block.attributes('data-cn-tooltip') || '';
      expect(tip).toContain('占轴 0.90s（最佳衔接）· 完整收招 4.66s · 静态预估');
      expect(tip).not.toContain('等待核心计算实际占轴');
      expect(tip).not.toContain('等待计算占轴');
      expect(tip).not.toContain('待确认');

      // Once settled, shows real completion label and hides legacy core note
      await compactWrapper.setProps({
        actions: [{
          ...pendingStaticAction,
          provisionalDerived: false,
          durationMs: 4660,
          sourceDurationMs: 4660,
          timing: { status: 'computed' },
          completion: { status: 'complete-follow-through', label: '完整出伤后衔接' },
          note: '本次核心主技能占轴；独立尾段另行结算',
        }],
      });
      await nextTick();
      const settledTip = block.attributes('data-cn-tooltip') || '';
      expect(settledTip).toContain('完整出伤后衔接');
      expect(settledTip).not.toContain('本次核心主技能占轴');
    } finally {
      compactWrapper.unmount();
    }

    // Legacy non-compact planning keeps original .cn-timing-pending & waiting copy
    const legacyWrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: false,
        planningMode: true,
        durationMs: 15000,
        actors,
        actions: [pendingStaticAction],
      }),
    });
    try {
      await nextTick();
      const legacyBlock = legacyWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-static-h"]');
      expect(legacyBlock.classes()).toContain('cn-timing-pending');
      const legacyTip = legacyBlock.attributes('data-cn-tooltip') || '';
      expect(legacyTip).toContain('等待计算占轴');
      expect(legacyTip).toContain('等待核心计算实际占轴');
    } finally {
      legacyWrapper.unmount();
    }
  });

  it('shows observed completion labels instead of 静态预估 for recovered replay actions in compactPlanning (FixObservedReplayLabel)', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const observedWithStop = {
      id: 'log-cast-220',
      type: 'skill',
      actorId: 'actor-101010',
      actorCharacterId: 101010,
      skillId: 10101012,
      name: '星鸣技',
      timelineName: '星鸣技',
      shortName: 'E',
      startMs: 1200,
      durationMs: 426,
      sourceDurationMs: 426,
      timing: { source: 'captured-combat', status: 'observed' },
      completion: { status: 'unverified', label: '记录到技能停止' },
      note: '实战记录 · 过程详情可查看包来源',
    };
    const observedWithoutStop = {
      id: 'log-cast-unstopped',
      type: 'skill',
      actorId: 'actor-101010',
      actorCharacterId: 101010,
      skillId: 10101013,
      name: '星决技',
      timelineName: '星决技',
      shortName: 'R',
      startMs: 3200,
      durationMs: 0,
      sourceDurationMs: null,
      timing: { source: 'captured-combat', status: 'observed' },
      completion: { status: 'unverified', label: '停止时刻待确认' },
      note: '实战记录 · 过程详情可查看包来源',
    };
    const editablePending = {
      id: 'editable-static-e',
      type: 'skill',
      actorId: 'actor-101010',
      actorCharacterId: 101010,
      skillId: 10101012,
      name: '星鸣技',
      timelineName: '星鸣技',
      shortName: 'E',
      startMs: 5400,
      durationMs: 0,
      displayDurationMs: 1480,
      timing: { status: 'pending' },
      note: '',
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        actors,
        actions: [observedWithStop, observedWithoutStop, editablePending],
      }),
    });
    try {
      await nextTick();
      const tipWithStop = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="log-cast-220"]').attributes('data-cn-tooltip') || '';
      expect(tipWithStop).toContain('0.426秒 · 记录到技能停止');
      expect(tipWithStop).toContain('实战记录');
      expect(tipWithStop).not.toContain('静态预估');

      const tipWithoutStop = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="log-cast-unstopped"]').attributes('data-cn-tooltip') || '';
      expect(tipWithoutStop).toContain('停止时刻待确认');
      expect(tipWithoutStop).toContain('实战记录');
      expect(tipWithoutStop).not.toContain('静态预估');
      expect(tipWithoutStop).not.toContain('0秒 ·');

      const tipEditable = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="editable-static-e"]').attributes('data-cn-tooltip') || '';
      expect(tipEditable).toContain('静态预估');
    } finally {
      wrapper.unmount();
    }
  });

  it('filters generic placeholder note from compact tooltips and renders derived split [强] 重击 without 追击 suffix while allowing click selection (WireInstantNormalChainAndSplitEnhancedHeavyUI)', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const part1Heavy = {
      id: 'a8',
      type: 'skill',
      actorId: 'actor-101010',
      actorCharacterId: 101010,
      skillId: 10101010,
      actionKind: 'charged-attack',
      name: '重击',
      timelineName: '重击',
      shortName: 'H',
      display: { familyName: '重击', variantName: '重击', variantKey: 'heavy', badge: '' },
      startMs: 7320,
      durationMs: 1280,
      sourceDurationMs: 1280,
      timing: { status: 'computed' },
      completion: { status: 'complete-follow-through', label: '完整出伤后衔接' },
      note: '该角色接入中的参考占轴，完整机制尚未验收',
    };
    const part2EnhancedFragment = {
      id: 'auto-burst-a8',
      type: 'skill',
      actorId: 'actor-101010',
      actorCharacterId: 101010,
      skillId: 10101010,
      actionKind: 'charged-attack',
      name: '强化重击',
      timelineName: '强化重击追击',
      shortName: '追',
      display: { familyName: '重击', variantName: '强化重击', variantKey: 'enhanced-heavy', badge: '强' },
      sourceTriggeredFragment: true,
      sourceInputActionId: 'a8',
      startMs: 8600,
      durationMs: 4380,
      sourceDurationMs: 4380,
      timing: { status: 'computed' },
      completion: { status: 'natural-end', label: '自然结束' },
      note: '满缘结自动派生强化重击；只读并随来源重击移动',
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        actors,
        actions: [part1Heavy, part2EnhancedFragment],
      }),
    });
    try {
      await nextTick();
      const b1 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="a8"]');
      const b2 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="auto-burst-a8"]');

      // Part 1 tooltip strips legacy generic placeholder note
      const tip1 = b1.attributes('data-cn-tooltip') || '';
      expect(tip1).not.toContain('该角色接入中的参考占轴，完整机制尚未验收');

      // Part 2 keeps meaningful auto-derived note, renders [强] badge, and omits 追击 suffix
      const tip2 = b2.attributes('data-cn-tooltip') || '';
      expect(tip2).toContain('满缘结自动派生强化重击');
      expect(b2.attributes('data-source-triggered-fragment')).toBe('true');
      expect(b2.attributes('data-source-input-action-id')).toBe('a8');
      expect(b2.find('[data-testid="cn-action-form-badge"]').text()).toBe('强');
      expect(b2.text()).toContain('重击');
      expect(b2.text()).not.toContain('追击');

      // Clicking derived fragment selects source editable action AND emits focus-item with fragment's own id
      await b2.trigger('click');
      expect(wrapper.emitted('select-action')?.at(-1)?.[0]?.actionId).toBe('a8');
      expect(wrapper.emitted('select-focus-item')?.at(-1)?.[0]).toMatchObject({
        kind: 'action',
        id: 'auto-burst-a8',
        fromTimelineClick: true,
      });
    } finally {
      wrapper.unmount();
    }
  });

  it('enforces 8px real entity min-width and crisp adjacent separation for short compact actions while preserving displayDurationMs, time anchors, and fit/manual zoom semantics', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const chainSpecs = [
      ['n1', 0, 220],
      ['n2', 360, 600],
      ['n3', 980, 320],
      ['n4', 1780, 380],
      ['n5', 2300, 500],
    ];
    const actions = [
      ...chainSpecs.map(([id, startMs, displayDurationMs], idx) => ({
        id,
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101001,
        actionKind: 'normal-attack',
        name: `普攻 ${idx + 1}段`,
        timelineName: `普攻 ${idx + 1}段`,
        shortName: `A${idx + 1}`,
        startMs,
        durationMs: 0,
        displayDurationMs,
        timing: { status: 'pending' },
      })),
      {
        id: 'kibo-q-short',
        type: 'kiboEvent',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 50000102,
        actionKind: 'kibo-skill',
        name: '奇波特技',
        timelineName: '奇波特技',
        shortName: 'Q',
        startMs: 5000,
        durationMs: 0,
        displayDurationMs: 240,
        timing: { status: 'pending' },
      },
      {
        id: 'observed-zero-stop',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        name: '星决技',
        timelineName: '星决技',
        shortName: 'R',
        startMs: 8000,
        durationMs: 0,
        timing: { source: 'captured-combat', status: 'observed' },
      },
    ];
    const prevResizeObserver = globalThis.ResizeObserver;
    const roInstances = [];
    globalThis.ResizeObserver = class MockResizeObserver {
      constructor(cb) {
        this.cb = cb;
        this.targets = new Set();
        roInstances.push(this);
      }
      observe(target) {
        this.targets.add(target);
      }
      disconnect() {
        this.targets.clear();
      }
    };
    const emitViewportWidth = async width => {
      const viewportEl = wrapper.get('[data-testid="workbench-timeline-viewport"]').element;
      Object.defineProperty(viewportEl, 'clientWidth', { configurable: true, value: width });
      for (const ro of roInstances) {
        if (ro.targets.has(viewportEl)) {
          ro.cb([{ target: viewportEl, contentRect: { width, height: 420 } }]);
        }
      }
      await nextTick();
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors,
        actions,
      }),
    });
    try {
      await nextTick();
      // Simulate 1440x900 timeline viewport (~550px clientWidth -> 0.75x fit zoom = 540px track, no overflow)
      await emitViewportWidth(550);
      const zoomInput = wrapper.get('[data-testid="workbench-timeline-zoom-input"]');
      expect(Number(zoomInput.element.value)).toBe(0.75);

      // Every positive-duration short action enforces 8px min-width while preserving exact left anchor & displayDurationMs
      for (const [id, startMs, displayDurationMs] of chainSpecs) {
        const el = wrapper.get(`[data-testid="workbench-timeline-action"][data-action-id="${id}"]`);
        expect(el.attributes('data-start-ms')).toBe(String(startMs));
        expect(el.attributes('data-display-duration-ms')).toBe(String(displayDurationMs));
        expect(el.element.style.minWidth).toBe('8px');
        expect(Number.parseFloat(el.element.style.left)).toBeCloseTo((startMs / 30000) * 100, 3);
        expect(Number.parseFloat(el.element.style.width)).toBeCloseTo((displayDurationMs / 30000) * 100, 3);
      }

      // At 0.75x (540px track = 18px/s): A1 (3.96px), A3 (5.76px), A4 (6.84px) are min-width clamped;
      // A2 (6.48px) overlaps A1 [0..8px] and A3 (17.64px) sits 0.36px from A2 [6.48..17.28px], so both get crisp left separation,
      // while A4 (32.04px) has a 6.4px clear gap after A3 [17.64..25.64px].
      expect(wrapper.get('[data-action-id="n1"]').classes()).toContain('is-cn-min-width');
      expect(wrapper.get('[data-action-id="n2"]').classes()).not.toContain('is-cn-min-width');
      expect(wrapper.get('[data-action-id="n2"]').classes()).toContain('is-cn-crowded-left');
      expect(wrapper.get('[data-action-id="n3"]').classes()).toContain('is-cn-min-width');
      expect(wrapper.get('[data-action-id="n3"]').classes()).toContain('is-cn-crowded-left');
      expect(wrapper.get('[data-action-id="n4"]').classes()).toContain('is-cn-min-width');
      expect(wrapper.get('[data-action-id="n4"]').classes()).not.toContain('is-cn-crowded-left');
      expect(wrapper.get('[data-action-id="n5"]').classes()).not.toContain('is-cn-min-width');

      // Short Kibo action also gets 8px min-width; zero-duration observed without displayDurationMs does not
      const kiboEl = wrapper.get('[data-action-id="kibo-q-short"]');
      expect(kiboEl.element.style.minWidth).toBe('8px');
      expect(kiboEl.classes()).toContain('is-cn-min-width');
      const zeroObserved = wrapper.get('[data-action-id="observed-zero-stop"]');
      expect(zeroObserved.element.style.minWidth).toBe('');

      // 1920x1080 (~1030px clientWidth) still computes 1.25x fit zoom (900px track), where only A1 (6.6px) is min-width clamped
      await emitViewportWidth(1030);
      expect(Number(zoomInput.element.value)).toBe(1.25);
      expect(wrapper.get('[data-action-id="n1"]').classes()).toContain('is-cn-min-width');
      expect(wrapper.get('[data-action-id="n2"]').classes()).not.toContain('is-cn-crowded-left');
      expect(wrapper.get('[data-action-id="n3"]').classes()).not.toContain('is-cn-min-width');

      // Manual zoom to 0.5x is preserved and keeps every short segment >= 8px with adjacent separation
      await zoomInput.setValue('0.5');
      await nextTick();
      expect(Number(zoomInput.element.value)).toBe(0.5);
      expect(wrapper.get('[data-action-id="n1"]').element.style.minWidth).toBe('8px');
      expect(wrapper.get('[data-action-id="n2"]').classes()).toContain('is-cn-crowded-left');
      expect(wrapper.get('[data-action-id="n5"]').classes()).toContain('is-cn-crowded-left');
    } finally {
      wrapper.unmount();
      globalThis.ResizeObserver = prevResizeObserver;
    }
  });

  it('keeps end-of-timeline 8px compact action entities flush inside the right track boundary across 4x..0.5x zooms while preserving exact startMs and displayDurationMs', async () => {
    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const actions = [
      {
        id: 'e-start',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101012,
        actionKind: 'star-skill',
        name: '星鸣技',
        timelineName: '星鸣技',
        shortName: 'E',
        startMs: 0,
        durationMs: 1480,
        displayDurationMs: 1480,
        timing: { status: 'computed' },
      },
      {
        id: 'r-near-end-safe',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        actionKind: 'ultimate',
        name: '星决技',
        timelineName: '星决技',
        shortName: 'R',
        startMs: 29900,
        durationMs: 0,
        displayDurationMs: 5220,
        timing: { status: 'pending' },
      },
      {
        id: 'r-last-tick',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        actionKind: 'ultimate',
        name: '星决技',
        timelineName: '星决技',
        shortName: 'R',
        startMs: 29980,
        durationMs: 0,
        displayDurationMs: 5220,
        timing: { status: 'pending' },
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors,
        actions,
      }),
    });
    try {
      await nextTick();
      const zoomInput = wrapper.get('[data-testid="workbench-timeline-zoom-input"]');
      await zoomInput.setValue('4');
      await nextTick();
      expect(Number(zoomInput.element.value)).toBe(4);

      // At 4x (2880px track, 2878px inner): 29980ms has only ~1.92px remaining -> flush right: 0px with 8px min-width
      const lastTick = wrapper.get('[data-action-id="r-last-tick"]');
      expect(lastTick.attributes('data-start-ms')).toBe('29980');
      expect(lastTick.attributes('data-display-duration-ms')).toBe('5220');
      expect(lastTick.element.style.minWidth).toBe('8px');
      expect(lastTick.element.style.left).toBe('auto');
      expect(lastTick.element.style.right).toBe('0px');
      expect(lastTick.classes()).toContain('is-cn-end-clamped');

      // At 4x: 29900ms has ~9.59px remaining (>= 8.5px) -> keeps exact percentage left anchor, not end-clamped
      const safeNearEnd = wrapper.get('[data-action-id="r-near-end-safe"]');
      expect(safeNearEnd.classes()).not.toContain('is-cn-end-clamped');
      expect(Number.parseFloat(safeNearEnd.element.style.left)).toBeCloseTo((29900 / 30000) * 100, 3);
      expect(safeNearEnd.element.style.right).toBe('');

      // At 0.5x (360px track): both 29900ms (~1.19px remaining) and 29980ms (~0.24px remaining) clamp cleanly inside right edge
      await zoomInput.setValue('0.5');
      await nextTick();
      expect(wrapper.get('[data-action-id="r-near-end-safe"]').element.style.right).toBe('0px');
      expect(wrapper.get('[data-action-id="r-last-tick"]').element.style.right).toBe('0px');
      expect(wrapper.get('[data-action-id="r-last-tick"]').classes()).toContain('is-cn-crowded-left');
    } finally {
      wrapper.unmount();
    }
  });

  it('opens dense ♦ rotated-bbox candidate popover for overlapping same-lane diamonds (1220ms/1480ms), picks exact 1220ms hit without moving cursor, opens graph directly, and suppresses during drag', async () => {
    const actions = [
      {
        id: 'act-e',
        name: '星鸣技',
        type: 'skill',
        actorId: 'actor-101010',
        actor: { id: 'actor-101010', name: '涂山小玉' },
        startMs: 0,
        durationMs: 1480,
      },
      {
        id: 'act-r',
        name: '星决技',
        type: 'ultimate',
        actorId: 'actor-101010',
        actor: { id: 'actor-101010', name: '涂山小玉' },
        startMs: 1480,
        durationMs: 2200,
      },
    ];
    const cnDefaultHits = [
      {
        id: 'hit-1220',
        hitKey: 'hk-1220',
        snapshotIndex: 3,
        targetId: 'boss-1',
        actorId: 'actor-101010',
        actionId: 'act-e',
        timeMs: 1220,
        damage: 1420,
        ownerName: '涂山小玉',
        skillName: '星鸣技',
        selection: { snapshotIndex: 3, hitKey: 'hk-1220', targetId: 'boss-1' },
      },
      {
        id: 'hit-1480',
        hitKey: 'hk-1480',
        snapshotIndex: 4,
        targetId: 'boss-1',
        actorId: 'actor-101010',
        actionId: 'act-r',
        timeMs: 1480,
        damage: 3850,
        ownerName: '涂山小玉',
        skillName: '星决技',
        selection: { snapshotIndex: 4, hitKey: 'hk-1480', targetId: 'boss-1' },
      },
      {
        id: 'hit-6000',
        hitKey: 'hk-6000',
        snapshotIndex: 5,
        targetId: 'boss-1',
        actorId: 'actor-101010',
        actionId: 'act-r',
        timeMs: 6000,
        damage: 900,
        ownerName: '涂山小玉',
        skillName: '星决技',
        selection: { snapshotIndex: 5, hitKey: 'hk-6000', targetId: 'boss-1' },
      },
    ];

    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions,
        cnDefaultHits,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true },
      }),
    });
    try {
      await nextTick();
      const diamonds = wrapper.findAll('[data-testid="cn-timeline-review-hit"]');
      expect(diamonds).toHaveLength(3);
      const d1220 = diamonds.find(d => d.attributes('data-hit-key') === 'hk-1220');
      const d1480 = diamonds.find(d => d.attributes('data-hit-key') === 'hk-1480');
      const d6000 = diamonds.find(d => d.attributes('data-hit-key') === 'hk-6000');

      // Mock overlapping rotated bounding boxes for 1220ms and 1480ms at 1.25x, isolated box for 6000ms
      d1220.element.getBoundingClientRect = () => createRect(195, 160, 12, 12);
      d1480.element.getBoundingClientRect = () => createRect(202, 160, 12, 12);
      d6000.element.getBoundingClientRect = () => createRect(420, 160, 12, 12);

      // 1) Isolated 6000ms diamond selects directly without opening popover or moving cursor
      d6000.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 426, clientY: 166 }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-hit-candidate-popover"]')).toBeNull();
      expect(wrapper.emitted('select-timeline-frame')).toBeUndefined();
      expect(wrapper.emitted('select-focus-item')?.[0]?.[0]).toMatchObject({
        kind: 'hit',
        id: 'hk-6000',
      });

      // 2) Clicking overlap zone between 1220ms and 1480ms opens candidate popover with 合计
      d1480.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 204, clientY: 166 }));
      await nextTick();
      const pop = document.body.querySelector('[data-testid="cn-hit-candidate-popover"]');
      expect(pop).toBeTruthy();
      expect(pop.textContent).toContain('此处 2 笔命中');
      expect(pop.textContent).toContain('合计 5,270');
      expect(pop.querySelectorAll('[title]')).toHaveLength(0);
      expect(pop.querySelectorAll('select')).toHaveLength(0);

      // Picking 1220ms selects hk-1220 explicitly (never hijacked to 1480ms) and does NOT move cursor
      const opts = [...pop.querySelectorAll('[data-testid="cn-hit-candidate-option"]')];
      expect(opts).toHaveLength(2);
      // Action-scoped ordinal (#1 for act-e hit #1, #1 for act-r hit #1) + closest-to-click highlight badge
      const ordinals = [...pop.querySelectorAll('[data-testid="cn-hit-candidate-ordinal"]')].map(el => el.textContent.trim());
      expect(ordinals).toEqual(['#1', '#1']);
      const closestOpts = opts.filter(el => el.getAttribute('data-closest') === 'true');
      expect(closestOpts).toHaveLength(1);
      expect(closestOpts[0].classList.contains('is-closest')).toBe(true);
      expect(closestOpts[0].querySelector('[data-testid="cn-hit-candidate-closest-badge"]')?.textContent.trim()).toBe('最近');
      opts[0].click();
      await nextTick();
      expect(wrapper.emitted('select-timeline-frame')).toBeUndefined();
      expect(wrapper.emitted('select-focus-item')?.at(-1)?.[0]).toMatchObject({
        kind: 'hit',
        id: 'hk-1220',
        data: expect.objectContaining({ timeMs: 1220, snapshotIndex: 3 }),
      });

      // 3) Reopen and click candidate's independent graph button -> emits open-hit-graph with persistent timeline diamond opener
      d1480.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 204, clientY: 166 }));
      await nextTick();
      const graphBtns = [...document.body.querySelectorAll('[data-testid="cn-hit-candidate-graph-btn"]')];
      expect(graphBtns).toHaveLength(2);
      graphBtns[0].click();
      await nextTick();
      const openGraphPayload = wrapper.emitted('open-hit-graph')?.[0]?.[0];
      expect(openGraphPayload).toMatchObject({
        origin: 'panel',
        selection: expect.objectContaining({ snapshotIndex: 3, hitKey: 'hk-1220' }),
      });
      expect(openGraphPayload.opener).toBe(d1480.element);
      expect(openGraphPayload.opener?.isConnected).toBe(true);

      // 4) Pointer drag >= 4px suppresses candidate popover
      d1480.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 204, clientY: 166 }));
      d1480.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 214, clientY: 166 }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-hit-candidate-popover"]')).toBeNull();

      // 5) Pointer drag out (55x24px) and back to exact origin before release MUST also cancel click (no popover)
      const downOut = new MouseEvent('pointerdown', { bubbles: true, clientX: 204, clientY: 166 });
      Object.defineProperty(downOut, 'pointerId', { value: 9 });
      d1480.element.dispatchEvent(downOut);
      const moveFar = new MouseEvent('pointermove', { bubbles: true, clientX: 259, clientY: 142 });
      Object.defineProperty(moveFar, 'pointerId', { value: 9 });
      window.dispatchEvent(moveFar);
      const moveBack = new MouseEvent('pointermove', { bubbles: true, clientX: 204, clientY: 166 });
      Object.defineProperty(moveBack, 'pointerId', { value: 9 });
      window.dispatchEvent(moveBack);
      const upBack = new MouseEvent('pointerup', { bubbles: true, clientX: 204, clientY: 166 });
      Object.defineProperty(upBack, 'pointerId', { value: 9 });
      window.dispatchEvent(upBack);
      d1480.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 204, clientY: 166 }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-hit-candidate-popover"]')).toBeNull();

      // 6) Genuine short press (< 4px jitter) still opens candidate popover cleanly
      const downShort = new MouseEvent('pointerdown', { bubbles: true, clientX: 204, clientY: 166 });
      Object.defineProperty(downShort, 'pointerId', { value: 10 });
      d1480.element.dispatchEvent(downShort);
      const moveTiny = new MouseEvent('pointermove', { bubbles: true, clientX: 206, clientY: 167 });
      Object.defineProperty(moveTiny, 'pointerId', { value: 10 });
      window.dispatchEvent(moveTiny);
      const upShort = new MouseEvent('pointerup', { bubbles: true, clientX: 206, clientY: 167 });
      Object.defineProperty(upShort, 'pointerId', { value: 10 });
      window.dispatchEvent(upShort);
      d1480.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 206, clientY: 167 }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-hit-candidate-popover"]')).toBeTruthy();
    } finally {
      wrapper.unmount();
    }
  });

  it('R4: unifies candidate popover ordinals with action hit indices (#4/#5/#6/#7 and 快照 #13 fallback), raises closest badge contrast to --slot-a, and prevents A4/A5 truncation when net width < 16px', async () => {
    const actions = [
      {
        id: 'act-multi',
        name: '星鸣技',
        timelineName: '星鸣技',
        shortName: 'E',
        type: 'skill',
        actorId: 'actor-101010',
        actor: { id: 'actor-101010', name: '涂山小玉' },
        startMs: 0,
        durationMs: 2600,
        displayDurationMs: 2600,
        timing: { status: 'computed' },
      },
      {
        id: 'act-a1',
        name: '普攻1',
        timelineName: '普攻1',
        shortName: 'A1',
        actionKind: 'normal-attack',
        type: 'skill',
        actorId: 'actor-101010',
        actor: { id: 'actor-101010', name: '涂山小玉' },
        startMs: 3000,
        durationMs: 700,
        displayDurationMs: 700,
        timing: { status: 'computed' },
      },
      {
        id: 'act-a4',
        name: '普攻4',
        timelineName: '普攻4',
        shortName: 'A4',
        actionKind: 'normal-attack',
        type: 'skill',
        actorId: 'actor-101010',
        actor: { id: 'actor-101010', name: '涂山小玉' },
        startMs: 4000,
        durationMs: 500,
        displayDurationMs: 500,
        timing: { status: 'computed' },
      },
      {
        id: 'act-a5',
        name: '普攻5',
        timelineName: '普攻5',
        shortName: 'A5',
        actionKind: 'normal-attack',
        type: 'skill',
        actorId: 'actor-101010',
        actor: { id: 'actor-101010', name: '涂山小玉' },
        startMs: 4600,
        durationMs: 600,
        displayDurationMs: 600,
        timing: { status: 'computed' },
      },
      {
        id: 'act-a-tiny',
        name: '普攻2',
        timelineName: '普攻2',
        shortName: 'A2',
        actionKind: 'normal-attack',
        type: 'skill',
        actorId: 'actor-101010',
        actor: { id: 'actor-101010', name: '涂山小玉' },
        startMs: 5400,
        durationMs: 280,
        displayDurationMs: 280,
        timing: { status: 'computed' },
      },
    ];

    // 7 hits belonging to act-multi (snapshots 5..11) + 1 detached hit without actionId (snapshot 12 -> 快照 #13)
    const cnDefaultHits = [
      { id: 'h1', hitKey: 'hk-1', snapshotIndex: 5, targetId: 'boss-1', actorId: 'actor-101010', actionId: 'act-multi', timeMs: 200, damage: 100, ownerName: '涂山小玉', skillName: '星鸣技', selection: { snapshotIndex: 5, hitKey: 'hk-1', targetId: 'boss-1' } },
      { id: 'h2', hitKey: 'hk-2', snapshotIndex: 6, targetId: 'boss-1', actorId: 'actor-101010', actionId: 'act-multi', timeMs: 400, damage: 100, ownerName: '涂山小玉', skillName: '星鸣技', selection: { snapshotIndex: 6, hitKey: 'hk-2', targetId: 'boss-1' } },
      { id: 'h3', hitKey: 'hk-3', snapshotIndex: 7, targetId: 'boss-1', actorId: 'actor-101010', actionId: 'act-multi', timeMs: 600, damage: 100, ownerName: '涂山小玉', skillName: '星鸣技', selection: { snapshotIndex: 7, hitKey: 'hk-3', targetId: 'boss-1' } },
      { id: 'h4', hitKey: 'hk-4', snapshotIndex: 8, targetId: 'boss-1', actorId: 'actor-101010', actionId: 'act-multi', timeMs: 1200, damage: 220, ownerName: '涂山小玉', skillName: '星鸣技', selection: { snapshotIndex: 8, hitKey: 'hk-4', targetId: 'boss-1' } },
      { id: 'h5', hitKey: 'hk-5', snapshotIndex: 9, targetId: 'boss-1', actorId: 'actor-101010', actionId: 'act-multi', timeMs: 1205, damage: 230, ownerName: '涂山小玉', skillName: '星鸣技', selection: { snapshotIndex: 9, hitKey: 'hk-5', targetId: 'boss-1' } },
      { id: 'h6', hitKey: 'hk-6', snapshotIndex: 10, targetId: 'boss-1', actorId: 'actor-101010', actionId: 'act-multi', timeMs: 1250, damage: 240, ownerName: '涂山小玉', skillName: '星鸣技', selection: { snapshotIndex: 10, hitKey: 'hk-6', targetId: 'boss-1' } },
      { id: 'h7', hitKey: 'hk-7', snapshotIndex: 11, targetId: 'boss-1', actorId: 'actor-101010', actionId: 'act-multi', timeMs: 1255, damage: 250, ownerName: '涂山小玉', skillName: '星鸣技', selection: { snapshotIndex: 11, hitKey: 'hk-7', targetId: 'boss-1' } },
      { id: 'h-orphan', hitKey: 'hk-orphan', snapshotIndex: 12, targetId: 'boss-1', actorId: 'actor-101010', actionId: null, timeMs: 1260, damage: 413, ownerName: '涂山小玉', skillName: '印记追加', selection: { snapshotIndex: 12, hitKey: 'hk-orphan', targetId: 'boss-1' } },
    ];

    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions,
        cnDefaultHits,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true },
      }),
    });
    try {
      await nextTick();
      // Zoom to 1.25x: 30s * 24px/s * 1.25 = 900px track -> 30px/s (100ms = 3px)
      // A1=700ms (21px, net 17px >= 16 -> 'A1'), A4=500ms (15px, net 11px < 16 -> '4'), A5=600ms (18px, net 14px < 16 -> '5'), A2=280ms (8.4px -> '')
      await wrapper.get('[data-testid="workbench-timeline-zoom-input"]').setValue('1.25');
      await nextTick();

      const blockA1 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-a1"]');
      const blockA4 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-a4"]');
      const blockA5 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-a5"]');
      const blockTiny = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-a-tiny"]');

      expect(blockA1.get('.action-block-copy strong').text()).toBe('A1');
      expect(blockA4.get('.action-block-copy strong').text()).toBe('4');
      expect(blockA5.get('.action-block-copy strong').text()).toBe('5');
      expect(blockTiny.get('.action-block-copy strong').text()).toBe('');

      // Full titles remain intact in data-cn-tooltip and aria-label
      expect(blockA4.attributes('data-cn-tooltip')).toContain('普攻4');
      expect(blockA4.attributes('aria-label')).toContain('普攻4');
      expect(blockA5.attributes('data-cn-tooltip')).toContain('普攻5');
      expect(blockA5.attributes('aria-label')).toContain('普攻5');

      // Open overlapping candidate popover containing act-multi hits #4..#7 and orphan snapshot #13
      const diamonds = wrapper.findAll('[data-testid="cn-timeline-review-hit"]');
      const d1200 = diamonds.find(d => d.attributes('data-time-ms') === '1200');
      const d1250 = diamonds.find(d => d.attributes('data-time-ms') === '1250');
      expect(d1200).toBeTruthy();
      expect(d1250).toBeTruthy();
      d1200.element.getBoundingClientRect = () => createRect(200, 160, 12, 12);
      d1250.element.getBoundingClientRect = () => createRect(203, 160, 12, 12);

      d1250.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 206, clientY: 166 }));
      await nextTick();

      const pop = document.body.querySelector('[data-testid="cn-hit-candidate-popover"]');
      expect(pop).toBeTruthy();
      const ordinals = [...pop.querySelectorAll('[data-testid="cn-hit-candidate-ordinal"]')].map(el => el.textContent.trim());
      expect(ordinals).toEqual(['#4', '#5', '#6', '#7', '快照 #13']);
    } finally {
      wrapper.unmount();
    }

    // Verify compiled CSS uses --slot-a (AA >= 4.5:1 in both themes) on .cn-hit-cand-closest-badge with 0 bare dark root leak
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { parse, compileStyle } = await import('@vue/compiler-sfc');
    const rel = 'src/features/workbench/TimelineGridPreview.vue';
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    const { descriptor, errors } = parse(src, { filename: rel });
    expect(errors).toEqual([]);
    const css = descriptor.styles.map((s, i) => {
      const res = compileStyle({ source: s.content, filename: rel, id: `data-v-r4-${i}`, scoped: Boolean(s.scoped) });
      expect(res.errors).toEqual([]);
      return res.code;
    }).join('\n');
    expect(css).toMatch(/\.cn-hit-cand-closest-badge\[data-v-r4-\d+\][^}]*color:\s*var\(--slot-a\)/);
    expect(css).not.toMatch(/(?:^|[},;\n])\s*\[data-theme=['"]dark['"]\]\s*(?:\[data-v-[^\]]+\])?\s*[{,]/);
  });

  it('validates real DOM visibility & uniqueness in resolveVisibleLocateTarget and focuses/flashes visible buff & action targets without moving cursor', async () => {
    const actions = [
      {
        id: 'act-e',
        name: '星鸣技',
        type: 'skill',
        actorId: 'actor-101010',
        actor: { id: 'actor-101010', name: '涂山小玉' },
        startMs: 0,
        durationMs: 1480,
      },
    ];
    const cnTimelineOverlays = {
      buffBars: [
        {
          id: 'buff:inst-visible-1',
          instanceId: 'inst-visible-1',
          targetKind: 'hero',
          targetId: 'actor-101010',
          label: '攻击 +8%',
          category: 'self',
          startMs: 0,
          endMs: 8000,
          isInternalControl: false,
        },
        {
          id: 'buff:inst-internal-1',
          instanceId: 'inst-internal-1',
          targetKind: 'hero',
          targetId: 'actor-101010',
          label: '内部标记',
          category: 'self',
          startMs: 0,
          endMs: 4000,
          isInternalControl: true,
        },
      ],
      enemyDebuffs: [],
      cooldownBars: [],
      markTracks: [],
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        actions,
        cnTimelineOverlays,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, internalBuffs: false },
      }),
    });
    try {
      await nextTick();

      // 1) Visible unique buff resolves ok & revealLocatedTimelineTarget focuses exact buff bar + flash without moving cursor
      const okBuff = wrapper.vm.resolveVisibleLocateTarget({ kind: 'buff', id: 'inst-visible-1' });
      expect(okBuff.canLocate).toBe(true);
      expect(okBuff.id).toBe('buff:inst-visible-1');
      const revealBuff = await wrapper.vm.revealLocatedTimelineTarget({ kind: 'buff', id: 'inst-visible-1' });
      expect(revealBuff.ok).toBe(true);
      expect(document.activeElement?.getAttribute('data-buff-id')).toBe('buff:inst-visible-1');
      expect(document.activeElement?.getAttribute('data-cn-locate-flash')).toBe('true');
      expect(wrapper.emitted('select-timeline-frame')).toBeUndefined();

      // 2) Internal control buff hidden when internalBuffs=false
      const hiddenInternal = wrapper.vm.resolveVisibleLocateTarget({ kind: 'buff', id: 'inst-internal-1' });
      expect(hiddenInternal.canLocate).toBe(false);
      expect(hiddenInternal.reason).toContain('内部');

      // 3) Turning off Buff layer disables locating even previously visible buff with clear reason
      await wrapper.setProps({
        cnOverlayLayers: { hits: true, buffs: false, cooldowns: true, marks: true, internalBuffs: false },
      });
      await nextTick();
      const hiddenLayer = wrapper.vm.resolveVisibleLocateTarget({ kind: 'buff', id: 'inst-visible-1' });
      expect(hiddenLayer.canLocate).toBe(false);
      expect(hiddenLayer.reason).toContain('「Buff」图层当前已关闭');

      // 4) Visible unique action block resolves ok & receives focus + flash
      const okAction = wrapper.vm.resolveVisibleLocateTarget({ kind: 'action', id: 'act-e' });
      expect(okAction.canLocate).toBe(true);
      const revealAction = await wrapper.vm.revealLocatedTimelineTarget({ kind: 'action', id: 'act-e' });
      expect(revealAction.ok).toBe(true);
      expect(document.activeElement?.getAttribute('data-action-id')).toBe('act-e');
      expect(document.activeElement?.getAttribute('data-cn-locate-flash')).toBe('true');
      expect(wrapper.emitted('select-timeline-frame')).toBeUndefined();
    } finally {
      wrapper.unmount();
    }
  });

  it('T0-C: renders Summer brave-spear ([勇]) and heavy-thrust cleanly without formIndex=1 mislabeling, and shows 自然结束 · 保伤待核 on unverified compound actions', async () => {
    const actions = [
      {
        id: 'summer-a3',
        type: 'skill',
        actorId: 'actor-109002',
        actorCharacterId: 109002,
        skillId: 10900202,
        inputSkillId: 10900201,
        actionKind: 'normal-attack',
        name: '普攻 3段',
        timelineName: '普攻 3段',
        shortName: 'A3',
        startMs: 0,
        durationMs: 800,
        displayDurationMs: 800,
        mainLifecycle: { controlId: 10900202, formIndex: 1, termination: 'configured-frame-count' },
        display: { familyName: '普攻', variantName: '普攻 3段', variantKey: 'normal', stage: 3, stageCount: 6, badge: null },
      },
      {
        id: 'summer-spear',
        type: 'skill',
        actorId: 'actor-109002',
        actorCharacterId: 109002,
        skillId: 10900241,
        inputSkillId: 10900210,
        actionKind: 'charged-attack',
        name: '重击 · 勇毅投枪',
        timelineName: '重击 · 勇毅投枪',
        shortName: 'H',
        startMs: 1800,
        durationMs: 5840,
        displayDurationMs: 3400,
        display: { familyName: '重击', variantName: '重击 · 勇毅投枪', variantKey: 'brave-spear', stage: null, badge: '勇' },
      },
      {
        id: 'summer-thrust-unv',
        type: 'skill',
        actorId: 'actor-109002',
        actorCharacterId: 109002,
        skillId: 10900210,
        inputSkillId: 10900210,
        actionKind: 'charged-attack',
        name: '重击 · 突刺',
        timelineName: '重击 · 突刺',
        shortName: 'H',
        startMs: 6000,
        durationMs: 3520,
        displayDurationMs: 3520,
        handoffVerification: 'unverified-derived-handoff',
        display: { familyName: '重击', variantName: '重击 · 突刺', variantKey: 'heavy-thrust', stage: null, badge: null },
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
        actions,
      }),
    });
    try {
      await nextTick();
      const a3El = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="summer-a3"]');
      expect(a3El.text()).not.toContain('强化');
      expect(a3El.attributes('data-cn-tooltip') || '').not.toContain('强化');

      const spearEl = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="summer-spear"]');
      expect(spearEl.classes()).toContain('has-cn-form-variant');
      expect(spearEl.attributes('data-form-variant')).toBe('brave-spear');
      expect(spearEl.text()).toContain('勇');

      const thrustEl = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="summer-thrust-unv"]');
      expect(thrustEl.classes()).not.toContain('has-cn-form-variant');
      expect(thrustEl.attributes('data-cn-tooltip') || '').toContain('自然结束 · 保伤待核');
    } finally {
      wrapper.unmount();
    }
  });

  it('T0-C: dragging Summer A5 behind E@0 H@1800 snaps to grade-specific 5200ms (0弦) vs 6220ms (6弦), while unverified bare H -> E refuses snap and shows 自然结束 · 保伤待核', async () => {
    const buildActions = (followUp) => ([
      {
        id: 'sum-e',
        type: 'skill',
        actorId: 'actor-109002',
        actorCharacterId: 109002,
        skillId: 10900212,
        inputSkillId: 10900212,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        name: '星鸣技',
        timelineName: '星鸣技',
        shortName: 'E',
        startMs: 0,
        durationMs: 1800,
        displayDurationMs: 1800,
      },
      {
        id: 'sum-h',
        type: 'skill',
        actorId: 'actor-109002',
        actorCharacterId: 109002,
        skillId: 10900210,
        inputSkillId: 10900210,
        actionKind: 'charged-attack',
        inputActionKind: 'charged-attack',
        name: '重击 · 勇毅投枪',
        timelineName: '重击 · 勇毅投枪',
        shortName: 'H',
        startMs: 1800,
        durationMs: 3400,
        displayDurationMs: 3400,
      },
      followUp,
    ]);

    // 1) Grade 0 -> snaps A5 to 5200ms; Grade 6 -> snaps A5 to 6220ms
    for (const [grade, expectedSafeMs] of [[0, 5200], [6, 6220]]) {
      const a5 = {
        id: 'sum-a5',
        type: 'skill',
        actorId: 'actor-109002',
        actorCharacterId: 109002,
        skillId: 10900201,
        inputSkillId: 10900201,
        actionKind: 'normal-attack',
        inputActionKind: 'normal-attack',
        name: '普攻',
        timelineName: '普攻',
        shortName: 'A',
        startMs: expectedSafeMs + 600,
        durationMs: 600,
        displayDurationMs: 600,
      };
      const wrapper = mount(TimelineGridPreview, {
        attachTo: document.body,
        props: createTimelineProps({
          compactPlanning: true,
          planningMode: true,
          snapMs: 20,
          durationMs: 30000,
          cnStaticHandoffCatalog: true,
          cnPlanningSourceSnapshotId: 'cn-pc-3217420-planning',
          cnPlanningBaseline: { grade },
          cnPlanningBaselinesByCharacter: { 109002: { grade } },
          actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
          actions: buildActions(a5),
        }),
      });
      try {
        await nextTick();
        const trackRect = createRect(0, 100, 3000, 94);
        const laneEl = wrapper.get('[data-testid="workbench-timeline-lane"]').element;
        const rowEl = wrapper.get('[data-testid="workbench-timeline-row"]').element;
        const vpEl = wrapper.get('[data-testid="workbench-timeline-viewport"]').element;
        laneEl.getBoundingClientRect = () => trackRect;
        rowEl.getBoundingClientRect = () => trackRect;
        vpEl.getBoundingClientRect = () => createRect(0, 80, 3000, 300);

        const block = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="sum-a5"]');
        const startX = (a5.startMs / 30000) * 3000;
        const nearSafeX = (expectedSafeMs / 30000) * 3000 + 3; // within 6px snap window
        block.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: startX, clientY: 140 }));
        window.dispatchEvent(new MouseEvent('pointermove', { clientX: nearSafeX, clientY: 140 }));
        await nextTick();
        const ghost = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
        expect(ghost).toBeTruthy();
        expect(ghost.textContent).toContain((expectedSafeMs / 1000).toFixed(2));
        window.dispatchEvent(new MouseEvent('pointerup', { clientX: nearSafeX, clientY: 140 }));
        await nextTick();
        const moved = wrapper.emitted('move-selected-actions')?.at(-1)?.[0];
        expect(moved?.offsetMs).toBe(expectedSafeMs - a5.startMs);
      } finally {
        wrapper.unmount();
      }
    }

    // 2) Bare Summer H@0 followed by E -> candidate with same-tick uncertainty refuses snap & shows 自然结束 · 保伤待核
    const bareActions = [
      {
        id: 'sum-bare-h',
        type: 'skill',
        actorId: 'actor-109002',
        actorCharacterId: 109002,
        skillId: 10900210,
        inputSkillId: 10900210,
        actionKind: 'charged-attack',
        inputActionKind: 'charged-attack',
        name: '重击 · 突刺',
        timelineName: '重击 · 突刺',
        shortName: 'H',
        startMs: 0,
        durationMs: 3520,
        displayDurationMs: 3520,
      },
      {
        id: 'sum-next-e',
        type: 'skill',
        actorId: 'actor-109002',
        actorCharacterId: 109002,
        skillId: 10900212,
        inputSkillId: 10900212,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        name: '星鸣技',
        timelineName: '星鸣技',
        shortName: 'E',
        startMs: 4000,
        durationMs: 1800,
        displayDurationMs: 1800,
      },
    ];
    const wrapper2 = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        snapMs: 20,
        durationMs: 30000,
        cnStaticHandoffCatalog: true,
        cnPlanningSourceSnapshotId: 'cn-pc-3217420-planning',
        cnPlanningBaseline: { grade: 0 },
        cnPlanningBaselinesByCharacter: { 109002: { grade: 0 } },
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
        actions: bareActions,
      }),
    });
    try {
      await nextTick();
      const trackRect = createRect(0, 100, 3000, 94);
      const laneEl = wrapper2.get('[data-testid="workbench-timeline-lane"]').element;
      const rowEl = wrapper2.get('[data-testid="workbench-timeline-row"]').element;
      const vpEl = wrapper2.get('[data-testid="workbench-timeline-viewport"]').element;
      laneEl.getBoundingClientRect = () => trackRect;
      rowEl.getBoundingClientRect = () => trackRect;
      vpEl.getBoundingClientRect = () => createRect(0, 80, 3000, 300);

      const blockE = wrapper2.get('[data-testid="workbench-timeline-action"][data-action-id="sum-next-e"]');
      const startX = (4000 / 30000) * 3000;
      // Near uncertain 1560ms -> must NOT snap to 1560ms
      const uncertainX = (1580 / 30000) * 3000;
      blockE.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: startX, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: uncertainX, clientY: 140 }));
      await nextTick();
      expect(wrapper2.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');
      expect(wrapper2.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('1580');

      // Pure two-action catalog verifies bare H -> E safe at 1800ms -> snaps within 6px
      const near1800X = (1800 / 30000) * 3000 + 2;
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: near1800X, clientY: 140 }));
      await nextTick();
      const ghost = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      expect(ghost).toBeTruthy();
      expect(ghost.getAttribute('data-handoff-state')).toBe('safe');
      expect(ghost.textContent).toContain('不丢伤最佳衔接');
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: near1800X, clientY: 140 }));
      await nextTick();
      const moved = wrapper2.emitted('move-selected-actions')?.at(-1)?.[0];
      expect(moved?.offsetMs).toBe(1800 - 4000);

      // Synthetic unverified guide preserves 自然结束 · 保伤待核 UI state and refuses snap
      await wrapper2.setProps({
        cnStaticHandoffCatalog: false,
        cnHandoffPrefixKey: 'unverified-bare-prefix',
        cnHandoffGuides: [
          {
            prefixKey: 'unverified-bare-prefix',
            actorId: 'actor-109002',
            actionId: 'sum-bare-h',
            next: { actorId: 'actor-109002', inputType: 3, skillId: 10900212, gesture: 'tap', heldSinceMs: null },
            status: 'candidate',
            skipVerification: true,
            reason: 'unverified-derived-handoff',
            reasons: ['unverified-derived-handoff'],
            earliest: null,
            safe: null,
            effectSafe: null,
            naturalStopMs: 3520,
          },
        ],
      });
      await nextTick();
      blockE.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: startX, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: uncertainX, clientY: 140 }));
      await nextTick();
      const unverifiedGhost = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      expect(unverifiedGhost).toBeTruthy();
      expect(unverifiedGhost.getAttribute('data-handoff-state')).toBe('unverified');
      expect(unverifiedGhost.textContent).toContain('自然结束 · 保伤待核');
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: uncertainX, clientY: 140 }));
      await nextTick();
      const movedUnverified = wrapper2.emitted('move-selected-actions')?.at(-1)?.[0];
      expect(movedUnverified?.offsetMs).toBe(1580 - 4000);
    } finally {
      wrapper2.unmount();
    }

    // 3) Summer 3rd brave-spear H3 -> E drag snap at 0 SP: 15.90s (grade 0: 13080+2820) and 18.98s (grade 6: 15120+3860)
    for (const [grade, prefixStarts, expectedSafeMs] of [
      [0, [0, 1800, 5200, 6360, 7440, 10840, 12000, 13080], 15900],
      [6, [0, 1800, 6220, 7380, 8460, 12880, 14040, 15120], 18980],
    ]) {
      const slots = [12, 10, 1, 1, 10, 1, 1, 10];
      const kinds = ['star-skill', 'charged-attack', 'normal-attack', 'normal-attack', 'charged-attack', 'normal-attack', 'normal-attack', 'charged-attack'];
      const h3Actions = [
        ...slots.map((slot, idx) => ({
          id: `sum-h3-g${grade}-${idx}`,
          type: 'skill',
          actorId: 'actor-109002',
          actorCharacterId: 109002,
          skillId: 10900200 + slot,
          inputSkillId: 10900200 + slot,
          actionKind: kinds[idx],
          inputActionKind: kinds[idx],
          ...(slot === 1 ? { normalInputMode: 'tap' } : {}),
          name: slot === 12 ? '星鸣技' : slot === 10 ? '重击' : '普攻',
          timelineName: slot === 12 ? '星鸣技' : slot === 10 ? '重击' : '普攻',
          shortName: slot === 12 ? 'E' : slot === 10 ? 'H' : 'A',
          startMs: prefixStarts[idx],
          durationMs: 1800,
          displayDurationMs: 1800,
        })),
        {
          id: `sum-h3-e-g${grade}`,
          type: 'skill',
          actorId: 'actor-109002',
          actorCharacterId: 109002,
          skillId: 10900212,
          inputSkillId: 10900212,
          actionKind: 'star-skill',
          inputActionKind: 'star-skill',
          name: '星鸣技',
          timelineName: '星鸣技',
          shortName: 'E',
          startMs: 22000,
          durationMs: 1800,
          displayDurationMs: 1800,
        },
      ];
      const wrapper3 = mount(TimelineGridPreview, {
        attachTo: document.body,
        props: createTimelineProps({
          compactPlanning: true,
          planningMode: true,
          snapMs: 20,
          durationMs: 30000,
          cnStaticHandoffCatalog: true,
          cnPlanningSourceSnapshotId: 'cn-pc-3217420-planning',
          cnPlanningBaseline: { grade, initialEnergy: 0 },
          cnPlanningBaselinesByCharacter: { 109002: { grade, initialEnergy: 0 } },
          actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
          actions: h3Actions,
        }),
      });
      try {
        await nextTick();
        const trackRect = createRect(0, 100, 3000, 94);
        const laneEl = wrapper3.get('[data-testid="workbench-timeline-lane"]').element;
        const rowEl = wrapper3.get('[data-testid="workbench-timeline-row"]').element;
        const vpEl = wrapper3.get('[data-testid="workbench-timeline-viewport"]').element;
        laneEl.getBoundingClientRect = () => trackRect;
        rowEl.getBoundingClientRect = () => trackRect;
        vpEl.getBoundingClientRect = () => createRect(0, 80, 3000, 300);

        const dragBlockE = wrapper3.get(`[data-testid="workbench-timeline-action"][data-action-id="sum-h3-e-g${grade}"]`);
        const startX = (22000 / 30000) * 3000;
        const nearSafeX = (expectedSafeMs / 30000) * 3000 + 2;
        dragBlockE.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: startX, clientY: 140 }));
        window.dispatchEvent(new MouseEvent('pointermove', { clientX: nearSafeX, clientY: 140 }));
        await nextTick();
        const safeMarker = wrapper3.get('[data-testid="cn-handoff-marker"][data-handoff-kind="safe"]');
        expect(safeMarker.attributes('data-input-ms')).toBe(String(expectedSafeMs));
        expect(safeMarker.attributes('data-snapped')).toBe('true');
        const h3Ghost = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
        expect(h3Ghost?.getAttribute('data-handoff-state')).toBe('safe');
        window.dispatchEvent(new MouseEvent('pointerup', { clientX: nearSafeX, clientY: 140 }));
        await nextTick();
        const movedH3 = wrapper3.emitted('move-selected-actions')?.at(-1)?.[0];
        expect(movedH3?.offsetMs).toBe(expectedSafeMs - 22000);
      } finally {
        wrapper3.unmount();
      }
    }
  });

  it('T0-C: @vue/compiler-sfc scoped dark styles across edited SFCs have zero bare dark root leaks', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { parse, compileStyle } = await import('@vue/compiler-sfc');
    const files = [
      'src/features/workbench/CnTimelineBuffBand.vue',
      'src/features/workbench/CnSelectionDamageDetail.vue',
      'src/features/workbench/CnRightAnalysisPanel.vue',
      'src/features/workbench/CnLibraryDragGhost.vue',
      'src/features/workbench/CnLaneHeaderControls.vue',
      'src/features/workbench/CnSyncResourceCurves.vue',
      'src/features/workbench/CnHitDamageLedger.vue',
      'src/features/workbench/TimelineOperationAxis.vue',
      'src/features/workbench/CnHitOriginGraphDialog.vue',
      'src/features/workbench/TimelineGridPreview.vue',
      'src/views/Workbench.vue',
    ];
    const bareDarkLeakRe = /(?:^|[},;\n])\s*\[data-theme=['"]dark['"]\]\s*(?:\[data-v-[^\]]+\])?\s*[{,]/;
    for (const rel of files) {
      const full = path.resolve(process.cwd(), rel);
      const source = fs.readFileSync(full, 'utf8');
      expect(source, `${rel} must use 星赐 instead of 星赋`).not.toContain('星赋');
      const { descriptor, errors } = parse(source, { filename: rel });
      expect(errors, rel).toEqual([]);
      for (const [idx, style] of descriptor.styles.entries()) {
        const res = compileStyle({
          source: style.content,
          filename: rel,
          id: `data-v-t0c${idx}`,
          scoped: Boolean(style.scoped),
        });
        expect(res.errors, `${rel} style[${idx}]`).toEqual([]);
        if (style.scoped) {
          expect(bareDarkLeakRe.test(res.code), `${rel} style[${idx}] leaked bare [data-theme="dark"]`).toBe(false);
        }
      }
    }
  });

  it('T0-C R2: preserves verified Buff/Debuff providers (kibo/abyss/unknown) on hero & enemy tracks without attributing external buffs to recipient hero', async () => {
    const cnTimelineOverlays = {
      buffBars: [
        {
          id: 'buff:summer-own-157',
          targetKind: 'hero',
          targetId: 'actor-109002',
          label: '勇毅',
          category: 'self',
          elementId: 109002157,
          providerKey: 'hero:109002',
          startMs: 0,
          endMs: 3360,
          durationMs: 3360,
          isStance: true,
          isCoreBuff: true,
          coreBuffRole: 'core-stance',
          isInternalControl: false,
          endReason: 'remove',
        },
        {
          id: 'buff:kibo-to-summer',
          targetKind: 'hero',
          targetId: 'actor-109002',
          label: '奇波光环增伤',
          category: 'kibo',
          sourceKind: 'kibo-skill',
          providerKey: 'kibo:500537',
          startMs: 0,
          endMs: 6000,
          durationMs: 6000,
          isInternalControl: false,
          endReason: 'expiry',
        },
        {
          id: 'buff:abyss-to-summer',
          targetKind: 'hero',
          targetId: 'actor-109002',
          label: '深渊增伤',
          category: 'env',
          providerKey: 'abyss:unknown',
          startMs: 6500,
          endMs: 12000,
          durationMs: 5500,
          isInternalControl: false,
          endReason: 'expiry',
        },
        {
          id: 'buff:missing-provider-to-summer',
          targetKind: 'hero',
          targetId: 'actor-109002',
          label: '无来源测试状态',
          category: 'self',
          providerKey: null,
          sourceActorId: null,
          startMs: 13000,
          endMs: 18000,
          durationMs: 5000,
          isInternalControl: false,
          endReason: 'expiry',
        },
      ],
      enemyDebuffs: [
        {
          id: 'debuff:wood-res-down',
          targetKind: 'enemy',
          targetId: 'enemy',
          label: '木元素抗性下降1',
          category: 'debuff',
          sourceKind: 'kibo-skill',
          providerKey: 'kibo:500537',
          startMs: 0,
          endMs: 8000,
          durationMs: 8000,
          isDebuff: true,
          isInternalControl: false,
          endReason: 'expiry',
        },
      ],
      cooldownBars: [],
      markTracks: [],
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
        actions: [],
        cnTimelineOverlays,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, internalBuffs: false },
      }),
    });
    try {
      await nextTick();
      const stanceTip = wrapper.get('[data-testid="cn-timeline-stance-bar"][data-buff-id="buff:summer-own-157"]').attributes('data-cn-tooltip') || '';
      expect(stanceTip).toContain('来源：夏儿');
      expect(stanceTip).not.toContain('hero:109002');

      const kiboTip = wrapper.get('[data-testid="cn-timeline-buff-bar"][data-buff-id="buff:kibo-to-summer"]').attributes('data-cn-tooltip') || '';
      expect(kiboTip).toContain('来源：柯瑞夏');
      expect(kiboTip).not.toContain('来源：夏儿');
      expect(kiboTip).not.toContain('500537');

      const abyssTip = wrapper.get('[data-testid="cn-timeline-buff-bar"][data-buff-id="buff:abyss-to-summer"]').attributes('data-cn-tooltip') || '';
      expect(abyssTip).toContain('来源：深渊环境');
      expect(abyssTip).not.toContain('来源：夏儿');

      const missingTip = wrapper.get('[data-testid="cn-timeline-buff-bar"][data-buff-id="buff:missing-provider-to-summer"]').attributes('data-cn-tooltip') || '';
      expect(missingTip).toContain('来源：未知来源');
      expect(missingTip).not.toContain('来源：夏儿');
      expect(missingTip).not.toContain('来源：自身');

      const enemyTip = wrapper.get('[data-testid="cn-timeline-buff-bar"][data-buff-id="debuff:wood-res-down"]').attributes('data-cn-tooltip') || '';
      expect(enemyTip).toContain('来源：柯瑞夏');
      expect(enemyTip).not.toContain('敌方状态');
      expect(enemyTip).not.toContain('500537');
    } finally {
      wrapper.unmount();
    }
  });

  it('T1-C: distinguishes all 5 handoff states (earliest / safe / effectSafe / unverified / blocked) with strict snap gating for Ruby H & Maple E', async () => {
    const rubyActions = [
      {
        id: 'ruby-h',
        type: 'skill',
        actorId: 'actor-103002',
        actorCharacterId: 103002,
        skillId: 10300210,
        inputSkillId: 10300210,
        actionKind: 'charged-attack',
        inputActionKind: 'charged-attack',
        name: '重击',
        timelineName: '重击',
        startMs: 0,
        durationMs: 3500,
        displayDurationMs: 3500,
        optimalDisplayCutoffMs: null,
        optimalDisplayNaturalDurationMs: 3500,
        timing: { status: 'pending' },
      },
      {
        id: 'ruby-e',
        type: 'skill',
        actorId: 'actor-103002',
        actorCharacterId: 103002,
        skillId: 10300212,
        inputSkillId: 10300212,
        actionKind: 'star-skill',
        inputActionKind: 'star-skill',
        name: '星鸣技',
        timelineName: '星鸣技',
        startMs: 2000,
        durationMs: 1200,
        displayDurationMs: 1200,
        timing: { status: 'pending' },
      },
      {
        id: 'ruby-r',
        type: 'skill',
        actorId: 'actor-103002',
        actorCharacterId: 103002,
        skillId: 10300213,
        inputSkillId: 10300213,
        actionKind: 'ultimate',
        inputActionKind: 'ultimate',
        name: '星决技',
        timelineName: '星决技',
        startMs: 4000,
        durationMs: 1600,
        displayDurationMs: 1600,
        timing: { status: 'pending' },
      },
    ];

    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        snapMs: 20,
        durationMs: 30000,
        cnStaticHandoffCatalog: true,
        cnPlanningSourceSnapshotId: 'cn-pc-3217420-planning',
        cnPlanningBaseline: { grade: 0, initialEnergy: 0 },
        cnPlanningBaselinesByCharacter: { 103002: { grade: 0, initialEnergy: 0 } },
        actors: [{ id: 'actor-103002', characterId: 103002, name: '红宝石' }],
        actions: rubyActions,
      }),
    });
    try {
      await nextTick();
      const trackRect = createRect(0, 100, 3000, 94);
      const laneEl = wrapper.get('[data-testid="workbench-timeline-lane"]').element;
      const rowEl = wrapper.get('[data-testid="workbench-timeline-row"]').element;
      const vpEl = wrapper.get('[data-testid="workbench-timeline-viewport"]').element;
      laneEl.getBoundingClientRect = () => trackRect;
      rowEl.getBoundingClientRect = () => trackRect;
      vpEl.getBoundingClientRect = () => createRect(0, 80, 3000, 300);

      // Action hover tooltip on Ruby H distinguishes 保效果最佳衔接 and never says 保伤
      const rubyHTip = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="ruby-h"]').attributes('data-cn-tooltip') || '';
      expect(rubyHTip).toContain('保效果最佳衔接');
      expect(rubyHTip).not.toContain('保伤');

      // 1) Drag Ruby E behind Ruby H: 540ms renders effectSafe glyph & snaps; 20ms earliest is NOT snap-eligible
      const blockE = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="ruby-e"]');
      const eStartX = (2000 / 30000) * 3000;
      const near540X = (540 / 30000) * 3000 + 2; // within 6px of 540ms
      blockE.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: eStartX, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: near540X, clientY: 140 }));
      await nextTick();

      const effMarker = wrapper.get('[data-testid="cn-handoff-marker"][data-handoff-kind="effectSafe"]');
      expect(effMarker.attributes('data-input-ms')).toBe('540');
      expect(effMarker.attributes('data-snap-eligible')).toBe('true');
      expect(effMarker.find('[data-handoff-glyph-kind="effectSafe"]').exists()).toBe(true);
      expect(effMarker.attributes('data-cn-tooltip')).toContain('保效果最佳衔接');
      expect(effMarker.attributes('data-cn-tooltip')).not.toContain('保伤');

      const earliestMarker = wrapper.get('[data-testid="cn-handoff-marker"][data-handoff-kind="earliest"]');
      expect(earliestMarker.attributes('data-input-ms')).toBe('20');
      expect(earliestMarker.attributes('data-snap-eligible')).toBe('false');

      const ghost = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      expect(ghost.getAttribute('data-handoff-state')).toBe('effectSafe');
      expect(ghost.textContent).toContain('保效果最佳衔接');
      expect(ghost.textContent).not.toContain('保伤');
      const alignLine = wrapper.get('[data-testid="cn-action-drag-align-line"]');
      expect(alignLine.classes()).toContain('is-snap-effectSafe');

      // Move near 20ms (unverified earliest) -> must NOT snap to 20ms!
      const near20X = (40 / 30000) * 3000; // 4px = 2px away from 20ms (2px)
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: near20X, clientY: 140 }));
      await nextTick();
      expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');
      expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('40');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await nextTick();

      // 2) Ruby H -> R at 0 SP: pure two-action relation keeps 540ms effectSafe snap (never decoupled by SP), while 20ms earliest stays non-snapping
      const blockR = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="ruby-r"]');
      const rStartX = (4000 / 30000) * 3000;
      blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: rStartX, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: near540X, clientY: 140 }));
      await nextTick();
      const rEffMarker = wrapper.get('[data-testid="cn-handoff-marker"][data-handoff-kind="effectSafe"]');
      expect(rEffMarker.attributes('data-input-ms')).toBe('540');
      expect(rEffMarker.attributes('data-snap-eligible')).toBe('true');
      expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('effectSafe');
      const ghost0Sp = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      expect(ghost0Sp.getAttribute('data-handoff-state')).toBe('effectSafe');
      expect(ghost0Sp.textContent).toContain('保效果最佳衔接');
      expect(ghost0Sp.textContent).not.toContain('保伤');
      // Near 20ms still refuses to snap to unverified earliest
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: near20X, clientY: 140 }));
      await nextTick();
      expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await nextTick();

      // 2b) Synthetic unverified guide preserves 自然结束 · 保伤待核 UI state
      await wrapper.setProps({
        cnStaticHandoffCatalog: false,
        cnHandoffPrefixKey: 'unverified-prefix',
        cnHandoffGuides: [
          {
            prefixKey: 'unverified-prefix',
            actorId: 'actor-103002',
            actionId: 'ruby-h',
            next: { actorId: 'actor-103002', inputType: 4, skillId: 10300213, gesture: 'tap', heldSinceMs: null },
            status: 'candidate',
            skipVerification: true,
            reason: 'unverified-derived-handoff',
            reasons: ['unverified-derived-handoff'],
            earliest: null,
            safe: null,
            effectSafe: null,
            naturalStopMs: 3500,
          },
        ],
      });
      await nextTick();
      blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: rStartX, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: near20X, clientY: 140 }));
      await nextTick();
      const unverifiedGhost = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      expect(unverifiedGhost.getAttribute('data-handoff-state')).toBe('unverified');
      expect(unverifiedGhost.textContent).toContain('自然结束 · 保伤待核');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await nextTick();

      // 3) Blocked live guide (handoff-insufficient-sp) shows 资源不足 state on drag ghost & feedback bar
      await wrapper.setProps({
        cnHandoffPrefixKey: 'blocked-prefix',
        cnHandoffGuides: [
          {
            prefixKey: 'blocked-prefix',
            actorId: 'actor-103002',
            actionId: 'ruby-h',
            next: { actorId: 'actor-103002', inputType: 4, skillId: 10300213, gesture: 'tap', heldSinceMs: null },
            status: 'blocked',
            reasons: ['handoff-insufficient-sp'],
            earliest: null,
            safe: null,
            effectSafe: null,
            naturalStopMs: 3500,
          },
        ],
      });
      await nextTick();
      blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: rStartX, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: (1000 / 30000) * 3000, clientY: 140 }));
      await nextTick();
      const blockedGhost = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      expect(blockedGhost.getAttribute('data-handoff-state')).toBe('blocked');
      expect(blockedGhost.textContent).toContain('资源不足');
      expect(wrapper.get('[data-testid="cn-drag-feedback"]').text()).toContain('资源不足');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await nextTick();
    } finally {
      wrapper.unmount();
    }

    // 4) Maple (199008) E@0 -> R at 100 SP snaps to effectSafe 920ms (never 保伤)
    const mapleWrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        snapMs: 20,
        durationMs: 30000,
        cnStaticHandoffCatalog: true,
        cnPlanningSourceSnapshotId: 'cn-pc-3217420-planning',
        cnPlanningBaseline: { grade: 0, initialEnergy: 100 },
        cnPlanningBaselinesByCharacter: { 199008: { grade: 0, initialEnergy: 100 } },
        actors: [{ id: 'actor-199008', characterId: 199008, name: '枫糖' }],
        actions: [
          {
            id: 'maple-e',
            type: 'skill',
            actorId: 'actor-199008',
            actorCharacterId: 199008,
            skillId: 19900812,
            inputSkillId: 19900812,
            actionKind: 'star-skill',
            inputActionKind: 'star-skill',
            name: '星鸣技',
            timelineName: '星鸣技',
            startMs: 0,
            durationMs: 4080,
            displayDurationMs: 4080,
            optimalDisplayCutoffMs: null,
            optimalDisplayNaturalDurationMs: 4080,
            timing: { status: 'pending' },
          },
          {
            id: 'maple-r',
            type: 'skill',
            actorId: 'actor-199008',
            actorCharacterId: 199008,
            skillId: 19900813,
            inputSkillId: 19900813,
            actionKind: 'ultimate',
            inputActionKind: 'ultimate',
            name: '星决技',
            timelineName: '星决技',
            startMs: 3000,
            durationMs: 1600,
            displayDurationMs: 1600,
            timing: { status: 'pending' },
          },
        ],
      }),
    });
    try {
      await nextTick();
      const trackRect = createRect(0, 100, 3000, 94);
      const laneEl = mapleWrapper.get('[data-testid="workbench-timeline-lane"]').element;
      const rowEl = mapleWrapper.get('[data-testid="workbench-timeline-row"]').element;
      const vpEl = mapleWrapper.get('[data-testid="workbench-timeline-viewport"]').element;
      laneEl.getBoundingClientRect = () => trackRect;
      rowEl.getBoundingClientRect = () => trackRect;
      vpEl.getBoundingClientRect = () => createRect(0, 80, 3000, 300);

      const mapleR = mapleWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="maple-r"]');
      mapleR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 300, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 93, clientY: 140 })); // 930ms -> within 6px of 920ms (92px)
      await nextTick();
      const alignLine = mapleWrapper.get('[data-testid="cn-action-drag-align-line"]');
      expect(alignLine.attributes('data-handoff-snap')).toBe('effectSafe');
      expect(alignLine.attributes('data-start-ms')).toBe('920');
      const mapleGhost = document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      expect(mapleGhost.textContent).toContain('保效果最佳衔接');
      expect(mapleGhost.textContent).not.toContain('保伤');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await nextTick();
    } finally {
      mapleWrapper.unmount();
    }
  });

  it('T1-C R1: resolves Lily (102001) inherited 意志 provider as 莉莉（切人继承）even when native layer writes recipient actor-199001 into sourceActorId/providerKey, while keeping external kibo/unknown providers intact', async () => {
    const lilyReport = {
      actions: [
        { id: 'import0', actorId: 'actor-102001', skillId: 10200112, startMs: 0, endMs: 1200 },
      ],
      teamSwitches: {
        requests: [
          { id: 'import1', sourceActorId: 'actor-102001', targetActorId: 'actor-199001', timeMs: 8200, accepted: true },
        ],
      },
      playerSwitchState: {
        roster: [
          { actorId: 'actor-102001', characterId: 102001, displayName: '莉莉', slot: 0 },
          { actorId: 'actor-199001', characterId: 199001, displayName: '星临者', slot: 1 },
        ],
      },
      timelineOverlays: {
        buffBars: [
          {
            id: 'buff:lily-orig',
            elementId: 102001421,
            targetKind: 'hero',
            targetId: 'actor-102001',
            sourceActorId: 'actor-102001',
            providerKey: 'hero:102001',
            actionId: 'import0',
            label: '意志',
            category: 'self',
            isCoreBuff: true,
            coreBuffRole: 'core-buff',
            isInternalControl: false,
            startMs: 20,
            endMs: 9540,
            durationMs: 9520,
            endReason: 'remove',
          },
          {
            id: 'buff:lily-inherited',
            elementId: 102001421,
            targetKind: 'hero',
            targetId: 'actor-199001',
            // Native layer overwrites sourceActorId/providerKey with recipient actor-199001
            sourceActorId: 'actor-199001',
            providerKey: 'hero:199001',
            actionId: 'import0',
            label: '意志',
            category: 'self',
            isCoreBuff: true,
            coreBuffRole: 'core-buff',
            isInternalControl: false,
            startMs: 8200,
            endMs: 24020,
            durationMs: 15820,
            endReason: 'expiry',
          },
        ],
        enemyDebuffs: [],
        cooldownBars: [],
        markTracks: [],
      },
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        actors: [
          { id: 'actor-102001', characterId: 102001, name: '莉莉' },
          { id: 'actor-199001', characterId: 199001, name: '星临者' },
        ],
        actions: [],
        cnSettledReport: lilyReport,
        cnTimelineOverlays: lilyReport.timelineOverlays,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, internalBuffs: false },
      }),
    });
    try {
      await nextTick();
      const origTip = wrapper.get('[data-testid="cn-timeline-buff-bar"][data-buff-id="buff:lily-orig"]').attributes('data-cn-tooltip') || '';
      expect(origTip).toContain('来源：莉莉');
      expect(origTip).not.toContain('切人继承');

      const inheritedTip = wrapper.get('[data-testid="cn-timeline-buff-bar"][data-buff-id="buff:lily-inherited"]').attributes('data-cn-tooltip') || '';
      expect(inheritedTip).toContain('来源：莉莉（切人继承）');
      expect(inheritedTip).not.toContain('来源：星临者');
      expect(inheritedTip).toContain('8.200 秒–24.020 秒');
    } finally {
      wrapper.unmount();
    }
  });

  it('T2-C: renders read-only special resources (Ruby/Syphilia/Faranta) without editable modal or fabricated initial values while keeping Xiaoyu editable', async () => {
    const actors = [
      { id: 'actor-103002', characterId: 103002, name: '红宝石' },
      { id: 'actor-107001', characterId: 107001, name: '西芙莉雅' },
      { id: 'actor-111001', characterId: 111001, name: '法兰塔' },
    ];
    const laneHeaders = [
      {
        slotIndex: 0,
        characterId: 103002,
        characterName: '红宝石',
        level: 50,
        grade: 0,
        initialEnergy: 100,
        maxEnergy: 100,
        specialResources: [
          { elementId: 103002047, name: '弹药', min: 0, capacity: 12, editableInitial: false, initial: null },
        ],
        equipmentSlots: [],
      },
      {
        slotIndex: 1,
        characterId: 107001,
        characterName: '西芙莉雅',
        level: 50,
        grade: 0,
        initialEnergy: 100,
        maxEnergy: 100,
        specialResources: [
          { elementId: 107001006, name: '风语', min: 0, capacity: 10, editableInitial: false, initial: null },
        ],
        equipmentSlots: [],
      },
      {
        slotIndex: 2,
        characterId: 111001,
        characterName: '法兰塔',
        level: 50,
        grade: 1,
        initialEnergy: 100,
        maxEnergy: 100,
        specialResources: [
          { elementId: 111001553, name: '追击', min: 0, capacity: 6, editableInitial: false, minimumGrade: 1, initial: null },
        ],
        equipmentSlots: [],
      },
    ];
    const settledSpecialCurves = [
      {
        actorId: 'actor-103002',
        characterId: 103002,
        elementId: 103002047,
        name: '弹药',
        min: 0,
        capacity: 12,
        editableInitial: false,
        initial: null,
        finalValue: 0,
        points: [{ timeMs: 540, value: 1 }, { timeMs: 3660, value: 0 }, { timeMs: 30000, value: 0 }],
        samples: [
          { timeMs: 540, actionId: 'ruby-h', before: 0, after: 1, delta: 1, kind: 'add' },
          { timeMs: 3660, actionId: 'ruby-a', before: 1, after: 0, delta: -1, kind: 'consume' },
        ],
      },
      {
        actorId: 'actor-107001',
        characterId: 107001,
        elementId: 107001006,
        name: '风语',
        min: 0,
        capacity: 10,
        editableInitial: false,
        initial: null,
        finalValue: 0,
        points: [
          { timeMs: 14800, value: 9 },
          { timeMs: 16460, value: 10 },
          { timeMs: 16460, value: 0 },
          { timeMs: 30000, value: 0 },
        ],
        samples: [
          { timeMs: 16460, actionId: 'wind-a10', before: 9, after: 10, delta: 1, kind: 'add' },
          { timeMs: 16460, actionId: 'wind-a10', before: 10, after: 0, delta: -10, kind: 'set' },
        ],
      },
      // Intentionally omit Faranta 111001553 to verify no fabricated capsule when no runtime instance exists
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: true,
        compactPlanning: true,
        durationMs: 30000,
        actors,
        actions: [],
        cnLaneHeaders: laneHeaders,
        cnResourceCurves: {
          durationMs: 30000,
          toughness: { max: 1000, points: [{ timeMs: 0, value: 1000 }], breakWindows: [] },
          sp: { max: 100, series: actors.map(a => ({ actorId: a.id, points: [{ timeMs: 0, value: 100 }], events: [] })) },
        },
        cnCurvesStatus: 'ready',
        cnSpecialResourceCurves: settledSpecialCurves,
        cnSpecialResourceIsBaseline: false,
      }),
    });
    try {
      await nextTick();
      const pills = wrapper.findAll('[data-testid="cn-lane-special-resource"]');
      expect(pills).toHaveLength(2);
      const rubyPill = wrapper.get('[data-testid="cn-lane-special-resource"][data-element-id="103002047"]');
      const windPill = wrapper.get('[data-testid="cn-lane-special-resource"][data-element-id="107001006"]');
      expect(wrapper.find('[data-testid="cn-lane-special-resource"][data-element-id="111001553"]').exists()).toBe(false);

      // Pure read-only spans: before first sample (cursor = 0ms) show "—" instead of fabricating 0/12
      expect(rubyPill.element.tagName).toBe('SPAN');
      expect(rubyPill.attributes('data-readonly')).toBe('true');
      expect(rubyPill.attributes('data-editable')).toBe('false');
      expect(rubyPill.attributes('aria-haspopup')).toBeUndefined();
      expect(rubyPill.text()).toContain('弹药 —/12');
      expect(rubyPill.attributes('data-cn-tooltip')).toContain('只读');
      expect(rubyPill.attributes('data-cn-tooltip')).not.toContain('点击设置初始值');

      // Clicking read-only capsule MUST NOT open initial-value dialog
      await rubyPill.trigger('click');
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-special-resource-dialog"]')).toBeNull();
      expect(wrapper.emitted('update-cn-special-resource')).toBeUndefined();

      // Curves strip shows read-only focus chips & readout with —/capacity before first sample
      const rubyFocus = wrapper.get('[data-testid="cn-sp-focus-special-actor-103002-103002047"]');
      expect(rubyFocus.attributes('data-readonly')).toBe('true');
      expect(rubyFocus.attributes('data-cn-tooltip')).toContain('（只读）');
      const readout = wrapper.get('[data-testid="cn-sync-curves-readout"]').text();
      expect(readout).toContain('弹药 —/12');
      expect(readout).toContain('风语 —/10');
      expect(readout).not.toContain('待计算（初');

      // Same-tick Wind Speech 9->10->0 marker preserves both transitions in cluster tooltip
      const windMarker = wrapper.get('[data-testid="cn-special-resource-marker"][data-element-id="107001006"]');
      expect(windMarker.attributes('data-sample-count')).toBe('2');
      expect(windMarker.attributes('aria-label')).toContain('9 → 10');
      expect(windMarker.attributes('aria-label')).toContain('10 → 0');
      expect(windPill.attributes('data-readonly')).toBe('true');
    } finally {
      wrapper.unmount();
    }
  });

  it('T2-C: renders last 7 heroes derived forms cleanly without 被动/Skill*/blind 强化 and disambiguates split dual-Traveler 辉映 DAG locate', async () => {
    const derivedCases = [
      { id: 'd-misha', actorId: 'actor-107002', characterId: 107002, controlId: 10700210, formIndex: 1, expectLabel: '派生重击', expectFamily: '生花' },
      { id: 'd-abi-1', actorId: 'actor-107003', characterId: 107003, controlId: 10700310, formIndex: 1, expectLabel: '重击第二型', expectFamily: '阿比快打' },
      { id: 'd-abi-2', actorId: 'actor-107003', characterId: 107003, controlId: 10700310, formIndex: 2, expectLabel: '重击第三型', expectFamily: '阿比快打' },
      { id: 'd-sue', actorId: 'actor-109001', characterId: 109001, controlId: 10900143, formIndex: 0, expectLabel: '星鸣技追击', expectFamily: '涌雷动之跃' },
      { id: 'd-faranta', actorId: 'actor-111001', characterId: 111001, controlId: 11100105, formIndex: 3, expectLabel: '追击第1段', expectFamily: '疾风投羽' },
      { id: 'd-anise', actorId: 'actor-112002', characterId: 112002, controlId: 11200210, formIndex: 1, expectLabel: '派生重击', expectFamily: '慈爱的惩戒' },
      { id: 'd-trav-thrust', actorId: 'actor-199001', characterId: 199001, controlId: 19900101, formIndex: 1, expectLabel: '突刺', expectFamily: '跃动之星' },
      { id: 'd-trav-heavy', actorId: 'actor-199002', characterId: 199002, controlId: 19900210, formIndex: 1, expectLabel: '派生重击', expectFamily: '跃动之星' },
    ];
    const actors = [
      { id: 'actor-107002', characterId: 107002, name: '米砂' },
      { id: 'actor-107003', characterId: 107003, name: '阿比' },
      { id: 'actor-109001', characterId: 109001, name: '末音' },
      { id: 'actor-111001', characterId: 111001, name: '法兰塔' },
      { id: 'actor-112002', characterId: 112002, name: '艾妮丝' },
      { id: 'actor-199001', characterId: 199001, name: '星临者（男）' },
      { id: 'actor-199002', characterId: 199002, name: '星临者（女）' },
    ];
    const actions = derivedCases.map((c, i) => ({
      id: c.id,
      type: 'skill',
      actorId: c.actorId,
      actorCharacterId: c.characterId,
      skillId: c.controlId,
      inputSkillId: c.controlId,
      name: c.controlId === 10900143 ? '普攻 · 追击' : (i % 2 === 0 ? '被动' : `Skill${c.controlId}`),
      timelineName: c.controlId === 10900143 ? '普攻 · 追击' : '被动',
      flavorName: c.controlId === 10700310 ? '精灵弓术' : (c.controlId === 10900143 ? '追击' : '被动'),
      ...(c.controlId === 10900143
        ? { display: { familyName: '普攻', variantName: '普攻 · 追击', variantKey: 'normal-follow-up', badge: null } }
        : {}),
      shortName: 'H',
      startMs: i * 2500,
      durationMs: 2200,
      displayDurationMs: 2200,
      timing: { status: 'computed' },
      mainLifecycle: { controlId: c.controlId, formIndex: c.formIndex },
    }));
    const sharedInstanceId = 'actor|actor-199001|cn-native-counter:ast_199001189.asset|0|interval:1';
    const cnTimelineOverlays = {
      buffBars: [
        {
          id: `buff:${sharedInstanceId}`,
          instanceId: sharedInstanceId,
          elementId: 199001189,
          targetKind: 'hero',
          targetId: 'actor-199001',
          sourceActorId: 'actor-199001',
          providerKey: 'hero:199001',
          actionId: 'd-trav-thrust',
          label: '辉映',
          effectSummary: '全队防御百分比穿透提高 10%',
          category: 'self',
          isCoreBuff: true,
          coreBuffRole: 'core-buff',
          isInternalControl: false,
          startMs: 0,
          endMs: 10000,
          durationMs: 10000,
          endReason: 'remove',
          endReasonKind: 'reapplied',
          sourceSegmentIndex: 0,
        },
        {
          id: `buff:${sharedInstanceId}:source:1`,
          instanceId: sharedInstanceId,
          elementId: 199001189,
          targetKind: 'hero',
          targetId: 'actor-199001',
          sourceActorId: 'actor-199002',
          providerKey: 'hero:199002',
          actionId: 'd-trav-heavy',
          label: '辉映',
          effectSummary: '全队防御百分比穿透提高 10%',
          category: 'self',
          isCoreBuff: true,
          coreBuffRole: 'core-buff',
          isInternalControl: false,
          startMs: 10000,
          endMs: 24000,
          durationMs: 14000,
          endReason: 'expiry',
          sourceSegmentIndex: 1,
        },
      ],
      cooldownBars: [],
      markTracks: [],
      enemyDebuffs: [],
    };
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: true,
        compactPlanning: true,
        durationMs: 25000,
        actors,
        actions,
        cnTimelineOverlays,
        cnOverlayLayers: { buffs: true, cooldowns: true, marks: true, hits: true, internalBuffs: false },
      }),
    });
    try {
      await nextTick();
      for (const c of derivedCases) {
        const block = wrapper.get(`[data-testid="workbench-timeline-action"][data-action-id="${c.id}"]`);
        const tip = block.attributes('data-cn-tooltip') || '';
        expect(tip, c.id).toContain(c.expectLabel);
        expect(tip, c.id).toContain(c.expectFamily);
        expect(tip, c.id).not.toMatch(/被动|Skill\d|强化|精灵弓术|普攻 · 追击/);
        expect(block.text(), c.id).not.toMatch(/被动|Skill\d|强化|普攻 · 追击/);
      }
      // Split dual-Traveler 辉映 segments: segment 0 shows 重挂刷新, and exact bar.id locate disambiguates segment 0 vs segment 1
      const seg0Tip = wrapper.get(`[data-testid="cn-timeline-buff-bar"][data-buff-id="buff:${sharedInstanceId}"]`).attributes('data-cn-tooltip') || '';
      const seg1Tip = wrapper.get(`[data-testid="cn-timeline-buff-bar"][data-buff-id="buff:${sharedInstanceId}:source:1"]`).attributes('data-cn-tooltip') || '';
      expect(seg0Tip).toContain('重挂刷新');
      expect(seg1Tip).toContain('自然到期');
      const loc0 = wrapper.vm.resolveVisibleLocateTarget({ kind: 'buff', id: `buff:${sharedInstanceId}` });
      const loc1 = wrapper.vm.resolveVisibleLocateTarget({ kind: 'buff', id: `buff:${sharedInstanceId}:source:1` });
      expect(loc0.canLocate).toBe(true);
      expect(loc0.id).toBe(`buff:${sharedInstanceId}`);
      expect(loc1.canLocate).toBe(true);
      expect(loc1.id).toBe(`buff:${sharedInstanceId}:source:1`);
    } finally {
      wrapper.unmount();
    }
  });

  it('snaps dragged E to non-adjacent cooldown-ready point, snaps action<->switch bidirectionally, and treats on-enter entry skill as standard predecessor', async () => {
    const e1 = {
      id: 'e1',
      type: 'skill',
      actorId: 'actor-109002',
      actorCharacterId: 109002,
      skillId: 10900212,
      inputSkillId: 10900212,
      actionKind: 'star-skill',
      inputActionKind: 'star-skill',
      name: '星鸣技',
      startMs: 0,
      durationMs: 1800,
      displayDurationMs: 1800,
    };
    const h1 = {
      id: 'h1',
      type: 'skill',
      actorId: 'actor-109002',
      actorCharacterId: 109002,
      skillId: 10900210,
      inputSkillId: 10900210,
      actionKind: 'charged-attack',
      inputActionKind: 'charged-attack',
      name: '重击',
      startMs: 1800,
      durationMs: 2820,
      displayDurationMs: 2820,
    };
    const e2 = {
      id: 'e2',
      type: 'skill',
      actorId: 'actor-109002',
      actorCharacterId: 109002,
      skillId: 10900212,
      inputSkillId: 10900212,
      actionKind: 'star-skill',
      inputActionKind: 'star-skill',
      name: '星鸣技',
      startMs: 18000,
      durationMs: 1800,
      displayDurationMs: 1800,
    };
    const sw1 = {
      id: 'sw1',
      type: 'switch',
      actorId: 'actor-109002',
      actorCharacterId: 109002,
      targetActorId: 'actor-104001',
      targetCharacterId: 104001,
      name: '切人',
      startMs: 20000,
      durationMs: 0,
    };
    const chiyoE = {
      id: 'ce1',
      type: 'skill',
      actorId: 'actor-104001',
      actorCharacterId: 104001,
      skillId: 10400112,
      inputSkillId: 10400112,
      actionKind: 'star-skill',
      inputActionKind: 'star-skill',
      name: '星鸣技',
      startMs: 21500,
      durationMs: 1520,
      displayDurationMs: 1520,
    };
    const sw2 = {
      id: 'sw2',
      type: 'switch',
      actorId: 'actor-104001',
      actorCharacterId: 104001,
      targetActorId: 'actor-109002',
      targetCharacterId: 109002,
      name: '切人',
      startMs: 23000,
      durationMs: 0,
    };
    const summerEntry = {
      id: 'sw2-entry',
      type: 'skill',
      actorId: 'actor-109002',
      actorCharacterId: 109002,
      skillId: 10900221,
      inputSkillId: 10900221,
      actionKind: 'star-carry',
      name: '入场星携 · 踏波',
      startMs: 23000,
      durationMs: 6280,
      displayDurationMs: 2280,
      sourceTriggeredFragment: true,
      sourceInputActionId: 'sw2',
      sourceSwitchTriggerPhase: 'on-enter',
      derivedReadonly: true,
      mainLifecycle: { controlId: 10900221, formIndex: 0 },
    };
    const e3 = {
      id: 'e3',
      type: 'skill',
      actorId: 'actor-109002',
      actorCharacterId: 109002,
      skillId: 10900212,
      inputSkillId: 10900212,
      actionKind: 'star-skill',
      inputActionKind: 'star-skill',
      name: '星鸣技',
      startMs: 26500,
      durationMs: 1800,
      displayDurationMs: 1800,
    };

    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: true,
        compactPlanning: true,
        cnStaticHandoffCatalog: true,
        cnPlanningSourceSnapshotId: 'cn-pc-35102511-planning',
        snapMs: 20,
        durationMs: 30000,
        actors: [
          { id: 'actor-109002', characterId: 109002, name: '夏儿', role: '主输出' },
          { id: 'actor-104001', characterId: 104001, name: '源千代', role: '副输出' },
        ],
        actions: [e1, h1, e2, sw1, chiyoE, sw2, summerEntry, e3],
        selectedActionId: 'e2',
        cnTimelineOverlays: {
          buffBars: [],
          enemyDebuffs: [],
          markTracks: [],
          cooldownBars: [
            { id: 'cd-e1', actionId: 'e1', ownerActionId: 'e1', actorId: 'actor-109002', skillId: 10900212, startMs: 0, readyMs: 16008.5144, baseEndMs: 16000 },
            { id: 'cd-e2', actionId: 'e2', ownerActionId: 'e2', actorId: 'actor-109002', skillId: 10900212, startMs: 18000, readyMs: 34000, baseEndMs: 34000 },
          ],
        },
      }),
    });

    try {
      await vi.dynamicImportSettled();
      await flushPromises();
      await nextTick();
      const rows = wrapper.findAll('[data-testid="workbench-timeline-row"]');
      const lanes = wrapper.findAll('[data-testid="workbench-timeline-lane"]');
      const vpEl = wrapper.get('[data-testid="workbench-timeline-viewport"]').element;
      const summerRect = createRect(0, 100, 3000, 94);
      const chiyoRect = createRect(0, 200, 3000, 94);
      for (const lane of lanes) lane.element.getBoundingClientRect = () => createRect(0, 100, 3000, 200);
      rows[0].element.getBoundingClientRect = () => summerRect;
      rows[1].element.getBoundingClientRect = () => chiyoRect;
      vpEl.getBoundingClientRect = () => createRect(0, 80, 3000, 300);

      // 1) Non-adjacent cooldown-ready snap: drag e2 near 16020ms (from e1 CD 16008.5144ms)
      const e2Block = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="e2"]');
      e2Block.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 1800, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 1605, clientY: 140 }));
      await nextTick();
      const cdMarker = wrapper.find('[data-testid="cn-handoff-marker"][data-handoff-kind="cooldownReady"]');
      expect(cdMarker.exists()).toBe(true);
      expect(cdMarker.attributes('data-input-ms')).toBe('16020');
      expect(cdMarker.attributes('data-snapped')).toBe('true');
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: 1605, clientY: 140 }));
      await nextTick();
      const moveEvents = wrapper.emitted('move-selected-actions') ?? [];
      expect(moveEvents.at(-1)?.[0]).toMatchObject({ actionIds: ['e2'], offsetMs: 16020 - 18000 });

      // 2) Switch without entry skill -> incoming hero action snaps to sw1@20000ms earliest frame
      const ce1Block = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="ce1"]');
      ce1Block.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 2150, clientY: 240 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 2003, clientY: 240 }));
      await nextTick();
      const swMarker = wrapper.find('[data-testid="cn-handoff-marker"][data-handoff-kind="switchHandoff"]');
      expect(swMarker.exists()).toBe(true);
      expect(swMarker.attributes('data-input-ms')).toBe('20000');
      expect(swMarker.attributes('data-snapped')).toBe('true');
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: 2003, clientY: 240 }));
      await nextTick();
      const moveEvents2 = wrapper.emitted('move-selected-actions') ?? [];
      expect(moveEvents2.at(-1)?.[0]).toMatchObject({ actionIds: ['ce1'], offsetMs: 20000 - 21500 });

      // 3) Switch WITH on-enter entry skill (夏儿 入场星携@23000) -> standard safe handoff (+2320ms = 25320ms), NO 23000ms switchHandoff
      const e3Block = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="e3"]');
      e3Block.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 2650, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 2535, clientY: 140 }));
      await nextTick();
      const entrySafeMarker = wrapper.find('[data-testid="cn-handoff-marker"][data-handoff-kind="safe"]');
      expect(entrySafeMarker.exists()).toBe(true);
      expect(entrySafeMarker.attributes('data-input-ms')).toBe('25320');
      expect(entrySafeMarker.attributes('data-snapped')).toBe('true');
      expect(wrapper.find('[data-testid="cn-handoff-marker"][data-handoff-kind="switchHandoff"][data-input-ms="23000"]').exists()).toBe(false);
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: 2535, clientY: 140 }));
      await nextTick();
      const moveEvents3 = wrapper.emitted('move-selected-actions') ?? [];
      expect(moveEvents3.at(-1)?.[0]).toMatchObject({ actionIds: ['e3'], offsetMs: 25320 - 26500 });

      // 4) Action -> Switch snap (non-199001 partner 源千代): drag sw1 near e2's 收招切人 (18000 + 1500 = 19500ms)
      const sw1El = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="sw1"]');
      sw1El.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 2000, clientY: 140 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 1952, clientY: 140 }));
      await nextTick();
      const actionToSwMarker = wrapper.find('[data-testid="cn-handoff-marker"][data-handoff-kind="switchHandoff"][data-input-ms="19500"]');
      expect(actionToSwMarker.exists()).toBe(true);
      expect(actionToSwMarker.attributes('data-snapped')).toBe('true');
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: 1952, clientY: 140 }));
      await nextTick();
      const moveEvents4 = wrapper.emitted('move-selected-actions') ?? [];
      expect(moveEvents4.at(-1)?.[0]).toMatchObject({ offsetMs: 19500 - 20000 });
    } finally {
      wrapper.unmount();
    }
  });

  it('displays 鬼手协同 tooltip and coop marker class on edit-fast and full hit diamonds', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        durationMs: 12000,
        actors: [{ id: 'actor-104001', characterId: 104001, name: '源千代', role: '主输出' }],
        actions: [
          createAction({ id: 'a3-1', name: '普攻 3段·第1击', actorId: 'actor-104001', startMs: 2540 }),
        ],
        cnOverlayLayers: { buffs: false, internalBuffs: false, cooldowns: false, hits: true, marks: false },
        cnDefaultHits: [
          {
            hitKey: 'edit-fast-hit:0:a3-1:2660',
            reviewId: 'hit:2660:edit-fast-hit:0',
            timeMs: 2660,
            damage: null,
            actionId: 'a3-1',
            actorId: 'actor-104001',
            ownerKind: 'actor',
            ownerName: '源千代',
            skillName: '普攻 3段·第1击',
            editFastMarker: true,
          },
          {
            hitKey: 'edit-fast-hit:1:a3-1:3140',
            reviewId: 'hit:3140:edit-fast-hit:1',
            timeMs: 3140,
            damage: null,
            actionId: 'a3-1',
            actorId: 'actor-104001',
            ownerKind: 'actor',
            ownerName: '源千代',
            skillName: '普攻 3段·第1击 · 鬼手协同',
            hitLabel: '鬼手协同',
            editFastMarker: true,
          },
        ],
      }),
    });

    try {
      await nextTick();
      const hits = wrapper.findAll('[data-testid="cn-timeline-review-hit"]');
      expect(hits).toHaveLength(2);
      const swordHit = hits[0];
      const ghostHit = hits[1];
      expect(swordHit.classes()).not.toContain('is-coop');
      expect(swordHit.attributes('data-cn-tooltip')).toBe('2.66s · 源千代 · 普攻 3段·第1击');
      expect(ghostHit.classes()).toContain('is-coop');
      expect(ghostHit.attributes('data-hit-label')).toBe('鬼手协同');
      expect(ghostHit.attributes('data-cn-tooltip')).toBe('3.14s · 源千代 · 普攻 3段·第1击 · 鬼手协同');
    } finally {
      wrapper.unmount();
    }
  });

  it('Wave 2: renders dodge (闪), perfect-parry (挡), plunging-attack (跳), and derived dodge-attack (闪A) with ≥8px blocks, static handoff drag snap, and Shift/RMB/Space+LMB keystrip markers', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        compactPlanning: true,
        planningMode: true,
        snapMs: 20,
        durationMs: 30000,
        cnStaticHandoffCatalog: true,
        cnPlanningSourceSnapshotId: 'cn-pc-35102511-planning',
        cnPlanningBaseline: { grade: 0, initialEnergy: 100 },
        cnPlanningBaselinesByCharacter: { 104001: { grade: 0, initialEnergy: 100 } },
        actors: [{ id: 'actor-104001', characterId: 104001, name: '源千代' }],
        actions: [
          {
            id: 'chiyo-dodge',
            type: 'skill',
            actorId: 'actor-104001',
            actorCharacterId: 104001,
            skillId: 10400114,
            inputSkillId: 10400114,
            actionKind: 'dodge',
            inputActionKind: 'dodge',
            name: '闪避',
            timelineName: '闪避',
            shortName: '闪',
            startMs: 0,
            durationMs: 560,
            displayDurationMs: 560,
            timing: { status: 'computed' },
          },
          {
            id: 'chiyo-dodge-a',
            type: 'skill',
            actorId: 'actor-104001',
            actorCharacterId: 104001,
            skillId: 10400115,
            inputSkillId: 10400101,
            actionKind: 'normal-attack',
            inputActionKind: 'normal-attack',
            name: '普攻',
            timelineName: '普攻',
            shortName: 'A',
            mainLifecycle: { controlId: 10400115, formIndex: 0 },
            startMs: 200,
            durationMs: 800,
            displayDurationMs: 800,
            timing: { status: 'computed' },
          },
          {
            id: 'chiyo-parry',
            type: 'skill',
            actorId: 'actor-104001',
            actorCharacterId: 104001,
            skillId: 10400127,
            inputSkillId: 10400127,
            actionKind: 'perfect-parry',
            inputActionKind: 'perfect-parry',
            name: '格挡',
            timelineName: '格挡',
            shortName: '挡',
            startMs: 1400,
            durationMs: 2800,
            displayDurationMs: 2800,
            timing: { status: 'pending' },
          },
          {
            id: 'chiyo-plunge',
            type: 'skill',
            actorId: 'actor-104001',
            actorCharacterId: 104001,
            skillId: 10400111,
            inputSkillId: 10400111,
            actionKind: 'plunging-attack',
            inputActionKind: 'plunging-attack',
            name: '跳劈',
            timelineName: '跳劈',
            shortName: '跳',
            startMs: 4800,
            durationMs: 4400,
            displayDurationMs: 4400,
            timing: { status: 'pending' },
          },
        ],
      }),
    });
    try {
      await nextTick();
      // Derived 204 dodge-attack (10400115) displays as 闪A on timeline block & tooltip
      const dodgeAtkBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="chiyo-dodge-a"]');
      expect(dodgeAtkBlock.text()).toContain('闪A');
      expect(dodgeAtkBlock.attributes('data-cn-tooltip')).toContain('闪A');

      // Tactical blocks all have non-zero width style (never 0% / 1px hairline)
      for (const id of ['chiyo-dodge', 'chiyo-parry', 'chiyo-plunge']) {
        const block = wrapper.get(`[data-testid="workbench-timeline-action"][data-action-id="${id}"]`);
        expect(block.attributes('style')).toMatch(/width:\s*[1-9]/);
      }

      // Top keystrip (TimelineOperationAxis) renders Shift (arrow SVG + sr-only Shift), RMB (Mouse1), and Space+LMB (plunge)
      const opMarkers = wrapper.findAll('[data-testid="workbench-timeline-operation-marker"]');
      const dodgeMarker = opMarkers.find(m => m.attributes('data-command') === 'dodge');
      expect(dodgeMarker).toBeTruthy();
      expect(dodgeMarker.attributes('data-key-code')).toBe('ShiftLeft');
      expect(dodgeMarker.find('.op-shift-svg').exists()).toBe(true);
      expect(dodgeMarker.attributes('data-cn-tooltip')).toContain('Shift');
      expect(dodgeMarker.attributes('aria-label')).toContain('Shift');

      const parryMarker = opMarkers.find(m => m.attributes('data-command') === 'perfect-parry');
      expect(parryMarker).toBeTruthy();
      expect(parryMarker.attributes('data-key-code')).toBe('Mouse1');
      expect(parryMarker.find('.op-mouse-svg').exists()).toBe(true);
      expect(parryMarker.attributes('data-cn-tooltip')).toContain('RMB');

      const plungeMarker = opMarkers.find(m => m.attributes('data-command') === 'plunging-attack');
      expect(plungeMarker).toBeTruthy();
      expect(plungeMarker.attributes('data-key-code')).toBe('Mouse0');
      expect(plungeMarker.find('.op-mouse-svg').exists()).toBe(true);
      expect(plungeMarker.attributes('data-cn-tooltip')).toContain('Space+LMB');
      expect(plungeMarker.attributes('aria-label')).toContain('Space+LMB');
    } finally {
      wrapper.unmount();
    }
  });

  it('35102511 8-way handoff snaps (E->dodge/parry/plunge, dodge->A->闪A->E/A, plunge->A/E, parry->dodge), rejects unverified unknown/candidate snaps, and renders 209/204 tooltips', async () => {
    const live = 'cn-pc-35102511-planning';
    const laneWidth = 3000; // 30000ms / 3000px => 1px = 10ms, 6px snap window = 60ms
    const xForMs = ms => (ms / 30000) * laneWidth;

    const mountScenario = async ({ characterId = 104001, actorName = '源千代', actions, selectedActionId }) => {
      const wrapper = mount(TimelineGridPreview, {
        attachTo: document.body,
        props: createTimelineProps({
          compactPlanning: true,
          planningMode: true,
          durationMs: 30000,
          snapMs: 20,
          cnStaticHandoffCatalog: true,
          cnPlanningSourceSnapshotId: live,
          cnPlanningBaseline: { grade: 0, firstPassiveStartup: 0 },
          cnPlanningBaselinesByCharacter: { [characterId]: { grade: 0, firstPassiveStartup: 0 } },
          actors: [{ id: `actor-${characterId}`, characterId, name: actorName }],
          actions,
          selectedActionId,
          selectedActionIds: [selectedActionId],
          cnHandoffGuides: [],
          cnHandoffPrefixKey: '',
        }),
      });
      wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
        left: 0, top: 0, right: laneWidth, bottom: 200, width: laneWidth, height: 200, x: 0, y: 0, toJSON: () => ({}),
      });
      await nextTick();
      return wrapper;
    };

    // 1) Normal -> tactical (Chiyo E@0 -> dodge / perfect-parry / plunging-attack: earliest=20ms, safe=400ms)
    for (const [kind, skillId, shortName] of [
      ['dodge', 10400114, '闪'],
      ['perfect-parry', 10400127, '挡'],
      ['plunging-attack', 10400111, '跳'],
    ]) {
      const wrapper = await mountScenario({
        actions: [
          {
            id: 'chiyo-e',
            type: 'skill',
            actorId: 'actor-104001',
            actorCharacterId: 104001,
            skillId: 10400112,
            inputSkillId: 10400112,
            actionKind: 'star-skill',
            inputActionKind: 'star-skill',
            name: '百斩·一瞬',
            shortName: 'E',
            startMs: 0,
            durationMs: 400,
            displayDurationMs: 400,
            optimalDisplayCutoffMs: 400,
            optimalDisplayNaturalDurationMs: 3420,
            sourceSnapshotId: live,
          },
          {
            id: `chiyo-${kind}`,
            type: 'skill',
            actorId: 'actor-104001',
            actorCharacterId: 104001,
            skillId,
            inputSkillId: skillId,
            actionKind: kind,
            inputActionKind: kind,
            name: shortName,
            shortName,
            startMs: 2000,
            durationMs: 500,
            displayDurationMs: 500,
            sourceSnapshotId: live,
          },
        ],
        selectedActionId: `chiyo-${kind}`,
      });
      try {
        const block = wrapper.get(`[data-testid="workbench-timeline-action"][data-action-id="chiyo-${kind}"]`);
        if (kind === 'perfect-parry') {
          expect(block.attributes('data-cn-tooltip') || '').toContain(
            '固定靶无来袭场景下仅建模主动架势与取消后摇，不含极限格挡/弹反伤害',
          );
        }
        block.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: xForMs(2000), clientY: 60 }));
        // Drag near safe 400ms (420ms is 2px away, within 6px window)
        window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(420), clientY: 60 }));
        await nextTick();
        const alignSafe = wrapper.get('[data-testid="cn-action-drag-align-line"]');
        expect(alignSafe.attributes('data-start-ms'), `${kind} safe`).toBe('400');
        expect(alignSafe.attributes('data-handoff-snap'), `${kind} safe kind`).toBe('safe');
        // Drag near earliest 20ms (40ms is 2px away)
        window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(40), clientY: 60 }));
        await nextTick();
        const alignEarliest = wrapper.get('[data-testid="cn-action-drag-align-line"]');
        expect(alignEarliest.attributes('data-start-ms'), `${kind} earliest`).toBe('20');
        expect(alignEarliest.attributes('data-handoff-snap'), `${kind} earliest kind`).toBe('earliest');
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await nextTick();
      } finally {
        wrapper.unmount();
      }
    }

    // 2) 闪A (204#XX15) predecessor -> E (earliest=40ms, safe=240ms) and -> A (earliest=520ms, safe=520ms)
    const dodgeAWrapper = await mountScenario({
      actions: [
        {
          id: 'chiyo-dodge',
          type: 'skill',
          actorId: 'actor-104001',
          actorCharacterId: 104001,
          skillId: 10400114,
          inputSkillId: 10400114,
          actionKind: 'dodge',
          inputActionKind: 'dodge',
          name: '闪避',
          shortName: '闪',
          startMs: 0,
          durationMs: 20,
          displayDurationMs: 20,
          sourceSnapshotId: live,
        },
        {
          id: 'chiyo-da',
          type: 'skill',
          actorId: 'actor-104001',
          actorCharacterId: 104001,
          skillId: 10400115,
          inputSkillId: 10400101,
          actionKind: 'dodge-attack',
          inputActionKind: 'normal-attack',
          normalInputMode: 'tap',
          provisionalDerived: true,
          presentationHint: {
            skillId: 10400115,
            controlId: 10400115,
            formIndex: 0,
            bestCutoffDeltaMs: 220,
            naturalDurationMs: 3660,
            display: { variantKey: 'dodge-attack', variantName: '闪避普攻', shortName: '闪A' },
          },
          name: '闪A',
          timelineName: '闪A',
          shortName: '闪A',
          startMs: 20,
          durationMs: 220,
          displayDurationMs: 220,
          optimalDisplayCutoffMs: 220,
          optimalDisplayNaturalDurationMs: 3660,
          sourceSnapshotId: live,
        },
        {
          id: 'chiyo-after-da-e',
          type: 'skill',
          actorId: 'actor-104001',
          actorCharacterId: 104001,
          skillId: 10400112,
          inputSkillId: 10400112,
          actionKind: 'star-skill',
          inputActionKind: 'star-skill',
          name: '百斩·一瞬',
          shortName: 'E',
          startMs: 2000,
          durationMs: 400,
          displayDurationMs: 400,
          sourceSnapshotId: live,
        },
      ],
      selectedActionId: 'chiyo-after-da-e',
    });
    try {
      const daBlock = dodgeAWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="chiyo-da"]');
      expect(daBlock.attributes('data-cn-tooltip') || '').toContain('闪A');
      expect(daBlock.attributes('data-cn-tooltip') || '').toContain('原生技能名：闪A');

      const blockE = dodgeAWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="chiyo-after-da-e"]');
      blockE.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: xForMs(2000), clientY: 60 }));
      // 闪A@20 -> E safe = 20 + 220 = 240ms
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(260), clientY: 60 }));
      await nextTick();
      expect(dodgeAWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('240');
      expect(dodgeAWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('safe');
      // 闪A@20 -> E earliest = 20 + 20 = 40ms
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(60), clientY: 60 }));
      await nextTick();
      expect(dodgeAWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('40');
      expect(dodgeAWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('earliest');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      dodgeAWrapper.unmount();
    }

    // 3) Plunging-attack@0 -> A (safe=1020ms) and Perfect-parry@0 -> dodge (safe=2660ms)
    const tacticalPredWrapper = await mountScenario({
      actions: [
        {
          id: 'chiyo-plunge',
          type: 'skill',
          actorId: 'actor-104001',
          actorCharacterId: 104001,
          skillId: 10400111,
          inputSkillId: 10400111,
          actionKind: 'plunging-attack',
          inputActionKind: 'plunging-attack',
          name: '跳劈',
          shortName: '跳',
          startMs: 0,
          durationMs: 560,
          displayDurationMs: 560,
          sourceSnapshotId: live,
        },
        {
          id: 'chiyo-a',
          type: 'skill',
          actorId: 'actor-104001',
          actorCharacterId: 104001,
          skillId: 10400101,
          inputSkillId: 10400101,
          actionKind: 'normal-attack',
          inputActionKind: 'normal-attack',
          normalInputMode: 'tap',
          name: '普攻',
          shortName: 'A1',
          startMs: 3000,
          durationMs: 260,
          displayDurationMs: 260,
          sourceSnapshotId: live,
        },
      ],
      selectedActionId: 'chiyo-a',
    });
    try {
      const blockA = tacticalPredWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="chiyo-a"]');
      blockA.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: xForMs(3000), clientY: 60 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(1040), clientY: 60 }));
      await nextTick();
      expect(tacticalPredWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('1020');
      expect(tacticalPredWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('safe');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      tacticalPredWrapper.unmount();
    }

    // 4) Unverified unknown guard: Chiyo perfect-parry@0 -> A (status='unknown', earliest=420, safe=null) MUST NOT snap
    const unknownParryWrapper = await mountScenario({
      actions: [
        {
          id: 'chiyo-parry',
          type: 'skill',
          actorId: 'actor-104001',
          actorCharacterId: 104001,
          skillId: 10400127,
          inputSkillId: 10400127,
          actionKind: 'perfect-parry',
          inputActionKind: 'perfect-parry',
          name: '格挡',
          shortName: '挡',
          startMs: 0,
          durationMs: 2660,
          displayDurationMs: 2660,
          sourceSnapshotId: live,
        },
        {
          id: 'chiyo-a-after-parry',
          type: 'skill',
          actorId: 'actor-104001',
          actorCharacterId: 104001,
          skillId: 10400101,
          inputSkillId: 10400101,
          actionKind: 'normal-attack',
          inputActionKind: 'normal-attack',
          normalInputMode: 'tap',
          name: '普攻',
          shortName: 'A1',
          startMs: 4000,
          durationMs: 260,
          displayDurationMs: 260,
          sourceSnapshotId: live,
        },
      ],
      selectedActionId: 'chiyo-a-after-parry',
    });
    try {
      const blockA = unknownParryWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="chiyo-a-after-parry"]');
      blockA.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: xForMs(4000), clientY: 60 }));
      // Drag to 440ms (only 2px from unknown earliest 420ms): MUST NOT snap!
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(440), clientY: 60 }));
      await nextTick();
      expect(unknownParryWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('440');
      expect(unknownParryWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');
      const markers = unknownParryWrapper.findAll('[data-testid="cn-handoff-marker"]');
      expect(markers).toHaveLength(1);
      expect(markers[0].attributes('data-snap-eligible')).toBe('false');
      expect(markers[0].attributes('data-handoff-verified')).toBe('false');
      expect(markers[0].classes()).toContain('is-unverified');
      expect(markers[0].get('[data-testid="cn-handoff-marker-label"]').text()).toContain('（待核）');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      unknownParryWrapper.unmount();
    }

    // 5) Unverified candidate guard + native skillName tooltips: 199001 E@0 -> dodge (status='candidate', earliest=20, safe=null) MUST NOT snap, and 199001/109001 闪A show native skill names
    const candidateWrapper = await mountScenario({
      characterId: 199001,
      actorName: '星临者',
      actions: [
        {
          id: 'mc-e',
          type: 'skill',
          actorId: 'actor-199001',
          actorCharacterId: 199001,
          skillId: 19900112,
          inputSkillId: 19900112,
          actionKind: 'star-skill',
          inputActionKind: 'star-skill',
          name: '明耀之光',
          shortName: 'E',
          startMs: 0,
          durationMs: 900,
          displayDurationMs: 900,
          sourceSnapshotId: live,
        },
        {
          id: 'mc-dodge',
          type: 'skill',
          actorId: 'actor-199001',
          actorCharacterId: 199001,
          skillId: 19900114,
          inputSkillId: 19900114,
          actionKind: 'dodge',
          inputActionKind: 'dodge',
          name: '闪避',
          shortName: '闪',
          startMs: 2000,
          durationMs: 20,
          displayDurationMs: 20,
          sourceSnapshotId: live,
        },
        {
          id: 'mc-da',
          type: 'skill',
          actorId: 'actor-199001',
          actorCharacterId: 199001,
          skillId: 19900115,
          inputSkillId: 19900101,
          actionKind: 'dodge-attack',
          inputActionKind: 'normal-attack',
          name: '闪A',
          shortName: '闪A',
          startMs: 4000,
          durationMs: 400,
          displayDurationMs: 400,
          sourceSnapshotId: live,
        },
      ],
      selectedActionId: 'mc-dodge',
    });
    try {
      const mcDa = candidateWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="mc-da"]');
      expect(mcDa.attributes('data-cn-tooltip') || '').toContain('闪A');
      expect(mcDa.attributes('data-cn-tooltip') || '').toContain('原生技能名：冲刺攻击');

      const mcDodge = candidateWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="mc-dodge"]');
      mcDodge.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: xForMs(2000), clientY: 60 }));
      // Drag to 40ms (only 2px from candidate earliest 20ms): MUST NOT snap!
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(40), clientY: 60 }));
      await nextTick();
      expect(candidateWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('40');
      expect(candidateWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('');
      const markers = candidateWrapper.findAll('[data-testid="cn-handoff-marker"]');
      expect(markers).toHaveLength(1);
      expect(markers[0].attributes('data-snap-eligible')).toBe('false');
      expect(markers[0].classes()).toContain('is-unverified');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      candidateWrapper.unmount();
    }
  });

  it('35102511 consecutive dodge keeps 500ms snap in stale state and surfaces decoupled 2000ms 3-dodge cooldown-ready snap', async () => {
    const live = 'cn-pc-35102511-planning';
    const trackWidth = 3000;
    const durationMs = 30000;
    const xForMs = ms => (ms / durationMs) * trackWidth;

    const makeDodge = (id, startMs, timingStatus = 'stale') => ({
      id,
      type: 'skill',
      actorId: 'actor-104001',
      actorCharacterId: 104001,
      skillId: 10400114,
      inputSkillId: 10400114,
      actionKind: 'dodge',
      inputActionKind: 'dodge',
      name: '闪避',
      timelineName: '闪避',
      shortName: '闪',
      startMs,
      durationMs: 500,
      displayDurationMs: 500,
      sourceSnapshotId: live,
      timing: { status: timingStatus },
    });

    // 1) Stale state: d1@0 (stale) + d2@1200 -> dragging d2 near 500ms snaps to 500ms (safe)
    const staleWrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: true,
        compactPlanning: true,
        cnStaticHandoffCatalog: true,
        cnPlanningSourceSnapshotId: live,
        cnPlanningReportCurrent: false,
        cnPlanningReport: null,
        snapMs: 20,
        durationMs,
        actors: [{ id: 'actor-104001', characterId: 104001, name: '源千代', role: '主输出' }],
        actions: [makeDodge('d1', 0, 'stale'), makeDodge('d2', 1200, 'stale')],
        selectedActionId: 'd2',
      }),
    });
    try {
      staleWrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
        left: 0, top: 0, right: trackWidth, bottom: 200, width: trackWidth, height: 200, x: 0, y: 0, toJSON: () => ({}),
      });
      await nextTick();
      const d2Block = staleWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="d2"]');
      d2Block.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: xForMs(1200), clientY: 60 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(520), clientY: 60 }));
      await nextTick();
      const alignLine = staleWrapper.get('[data-testid="cn-action-drag-align-line"]');
      expect(alignLine.attributes('data-start-ms')).toBe('500');
      expect(alignLine.attributes('data-handoff-snap')).toBe('safe');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      staleWrapper.unmount();
    }

    // 2) 3-dodge 0-Worker static cooldown-ready snap: d1@0, d2@500, d3@1000, dragging d4@3000 -> snaps to 2020ms (cooldownReady) & 1500ms (pure two-action)
    const fourthWrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: true,
        compactPlanning: true,
        cnStaticHandoffCatalog: true,
        cnPlanningSourceSnapshotId: live,
        cnPlanningReportCurrent: false,
        cnPlanningReport: null,
        cnTimelineOverlays: { buffBars: [], enemyDebuffs: [], markTracks: [], cooldownBars: [] },
        snapMs: 20,
        durationMs,
        actors: [{ id: 'actor-104001', characterId: 104001, name: '源千代', role: '主输出' }],
        actions: [
          makeDodge('d1', 0, 'pending'),
          makeDodge('d2', 500, 'pending'),
          makeDodge('d3', 1000, 'pending'),
          makeDodge('d4', 3000, 'pending'),
        ],
        selectedActionId: 'd4',
      }),
    });
    try {
      fourthWrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
        left: 0, top: 0, right: trackWidth, bottom: 200, width: trackWidth, height: 200, x: 0, y: 0, toJSON: () => ({}),
      });
      await nextTick();
      const d4Block = fourthWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="d4"]');
      d4Block.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: xForMs(3000), clientY: 60 }));
      // Drag near 2020ms -> snaps to 闪避冷却就绪
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(2040), clientY: 60 }));
      await nextTick();
      const alignLine = fourthWrapper.get('[data-testid="cn-action-drag-align-line"]');
      expect(alignLine.attributes('data-start-ms')).toBe('2020');
      expect(alignLine.attributes('data-handoff-snap')).toBe('cooldownReady');
      // Drag near 1500ms -> pure two-action handoff still snaps to 1500ms
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(1520), clientY: 60 }));
      await nextTick();
      expect(fourthWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('1500');
      expect(fourthWrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('safe');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      fourthWrapper.unmount();
    }

    // 3) Settled 4-dodge ready state (0/500/1000/2020) dragging d4: no 1000ms bogus point, 1500ms is pure [earliest,safe] without cooldownReady, 2020ms is standalone cooldownReady
    const settledFourWrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: true,
        compactPlanning: true,
        cnStaticHandoffCatalog: true,
        cnPlanningSourceSnapshotId: live,
        cnPlanningReportCurrent: true,
        cnPlanningReport: null,
        cnTimelineOverlays: {
          buffBars: [],
          enemyDebuffs: [],
          markTracks: [],
          cooldownBars: [
            { id: 'cd:actor-104001:hero:dodge:10400114:1000:0', actorId: 'actor-104001', petId: null, actionId: 'd3', ownerActionId: 'd3', skillId: 10400114, skillSlot: 101, actionKind: 'dodge', startMs: 1000, baseEndMs: 2000, readyMs: 2020 },
            { id: 'live-cd:d1', actorId: 'actor-104001', petId: null, actionId: 'd1', ownerActionId: 'd1', skillId: 10400114, skillSlot: 101, actionKind: 'dodge', startMs: 0, baseEndMs: 1000, readyMs: 1000, livePreviewState: 'estimated' },
            { id: 'live-cd:d2', actorId: 'actor-104001', petId: null, actionId: 'd2', ownerActionId: 'd2', skillId: 10400114, skillSlot: 101, actionKind: 'dodge', startMs: 500, baseEndMs: 1500, readyMs: 1500, livePreviewState: 'estimated' },
          ],
        },
        snapMs: 20,
        durationMs,
        actors: [{ id: 'actor-104001', characterId: 104001, name: '源千代', role: '主输出' }],
        actions: [
          makeDodge('d1', 0, 'computed'),
          makeDodge('d2', 500, 'computed'),
          makeDodge('d3', 1000, 'computed'),
          makeDodge('d4', 2020, 'computed'),
        ],
        selectedActionId: 'd4',
      }),
    });
    try {
      settledFourWrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
        left: 0, top: 0, right: trackWidth, bottom: 200, width: trackWidth, height: 200, x: 0, y: 0, toJSON: () => ({}),
      });
      await nextTick();
      const d4Block = settledFourWrapper.get('[data-testid="workbench-timeline-action"][data-action-id="d4"]');
      d4Block.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: xForMs(2020), clientY: 60 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(1800), clientY: 60 }));
      await nextTick();
      const markers = settledFourWrapper.findAll('[data-testid="cn-handoff-marker"]');
      const byTime = new Map(markers.map(m => [m.attributes('data-input-ms'), m.attributes('data-handoff-kinds')]));
      expect(byTime.has('1000')).toBe(false);
      expect(byTime.get('1500')).not.toContain('cooldownReady');
      expect(byTime.get('2020')).toBe('cooldownReady');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      settledFourWrapper.unmount();
    }
  });

  it('r61: 35102511 Xiaoyu grade-4 drag of Heavy past Enhanced A3 shows earliest 8860ms & safe 9740ms snaps and switches ghost/block display 0ms live across all 4 zones', async () => {
    const live = 'cn-pc-35102511-planning';
    const trackWidth = 3000;
    const durationMs = 30000;
    const xForMs = ms => (ms / durationMs) * trackWidth;
    const grade4Baseline = { initialEnergy: 100, grade: 4 };
    const actions = [
      {
        id: 'xy-r',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101013,
        inputSkillId: 10101013,
        actionKind: 'ultimate',
        inputActionKind: 'ultimate',
        name: '星决技',
        timelineName: '星决技',
        shortName: 'R',
        startMs: 0,
        durationMs: 7800,
        displayDurationMs: 5160,
        displayNaturalDurationMs: 5160,
        optimalDisplayCutoffMs: 5160,
        sourceSnapshotId: live,
        timing: { source: 'cn-planning', status: 'pending', needsTimingData: true },
      },
      {
        id: 'xy-h1',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101042,
        inputSkillId: 10101010,
        actionKind: 'charged-attack',
        inputActionKind: 'charged-attack',
        name: '强化特殊重击',
        timelineName: '强化特殊重击',
        shortName: 'H',
        display: { familyName: '重击', variantName: '强化特殊重击', variantKey: 'enhanced-special-heavy', badge: '强特' },
        provisionalDerived: true,
        presentationHint: {
          skillId: 10101042,
          controlId: 10101042,
          formIndex: 1,
          sourceContext: { predecessorControlId: 10101013, predecessorFormIndex: 0, inputGesture: 'tap' },
          display: { familyName: '重击', variantName: '强化特殊重击', variantKey: 'enhanced-special-heavy', badge: '强特' },
        },
        startMs: 5160,
        durationMs: 3420,
        displayDurationMs: 520,
        displayNaturalDurationMs: 520,
        optimalDisplayCutoffMs: 520,
        sourceSnapshotId: live,
        timing: { source: 'cn-planning', status: 'pending', needsTimingData: true },
      },
      {
        id: 'xy-a1',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101001,
        inputSkillId: 10101001,
        actionKind: 'normal-attack',
        inputActionKind: 'normal-attack',
        normalInputMode: 'tap',
        name: '强化普攻 1/3',
        timelineName: '强化普攻 1/3',
        shortName: 'A1',
        display: { familyName: '普攻', variantName: '强化普攻 1/3', variantKey: 'enhanced-normal', stage: 1, stageCount: 3, badge: '强1' },
        provisionalDerived: true,
        presentationHint: {
          skillId: 10101001,
          controlId: 10101001,
          formIndex: 1,
          sourceContext: { predecessorControlId: 10101042, predecessorFormIndex: 1, inputGesture: 'tap' },
          display: { familyName: '普攻', variantName: '强化普攻 1/3', variantKey: 'enhanced-normal', stage: 1, stageCount: 3, badge: '强1' },
        },
        startMs: 6180,
        durationMs: 3600,
        displayDurationMs: 1100,
        displayNaturalDurationMs: 1100,
        optimalDisplayCutoffMs: 1100,
        sourceSnapshotId: live,
        timing: { source: 'cn-planning', status: 'pending', needsTimingData: true },
      },
      {
        id: 'xy-a2',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101004,
        inputSkillId: 10101001,
        actionKind: 'normal-attack',
        inputActionKind: 'normal-attack',
        normalInputMode: 'tap',
        name: '强化普攻 2/3',
        timelineName: '强化普攻 2/3',
        shortName: 'A2',
        display: { familyName: '普攻', variantName: '强化普攻 2/3', variantKey: 'enhanced-normal', stage: 2, stageCount: 3, badge: '强2' },
        provisionalDerived: true,
        presentationHint: {
          skillId: 10101004,
          controlId: 10101004,
          formIndex: 1,
          sourceContext: { predecessorControlId: 10101001, predecessorFormIndex: 1, inputGesture: 'tap' },
          display: { familyName: '普攻', variantName: '强化普攻 2/3', variantKey: 'enhanced-normal', stage: 2, stageCount: 3, badge: '强2' },
        },
        startMs: 7400,
        durationMs: 4680,
        displayDurationMs: 960,
        displayNaturalDurationMs: 960,
        optimalDisplayCutoffMs: 960,
        sourceSnapshotId: live,
        timing: { source: 'cn-planning', status: 'pending', needsTimingData: true },
      },
      {
        id: 'xy-a3',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101005,
        inputSkillId: 10101001,
        actionKind: 'normal-attack',
        inputActionKind: 'normal-attack',
        normalInputMode: 'tap',
        name: '强化普攻 3/3',
        timelineName: '强化普攻 3/3',
        shortName: 'A3',
        display: { familyName: '普攻', variantName: '强化普攻 3/3', variantKey: 'enhanced-normal', stage: 3, stageCount: 3, badge: '强3' },
        provisionalDerived: true,
        presentationHint: {
          skillId: 10101005,
          controlId: 10101005,
          formIndex: 1,
          sourceContext: { predecessorControlId: 10101004, predecessorFormIndex: 1, inputGesture: 'tap' },
          display: { familyName: '普攻', variantName: '强化普攻 3/3', variantKey: 'enhanced-normal', stage: 3, stageCount: 3, badge: '强3' },
        },
        startMs: 8840,
        durationMs: 3400,
        displayDurationMs: 500,
        displayNaturalDurationMs: 500,
        optimalDisplayCutoffMs: 500,
        sourceSnapshotId: live,
        timing: { source: 'cn-planning', status: 'pending', needsTimingData: true },
      },
      {
        id: 'xy-h2',
        type: 'skill',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101042,
        inputSkillId: 10101010,
        actionKind: 'charged-attack',
        inputActionKind: 'charged-attack',
        name: '强化特殊重击',
        timelineName: '强化特殊重击',
        shortName: 'H',
        display: { familyName: '重击', variantName: '强化特殊重击', variantKey: 'enhanced-special-heavy', badge: '强特' },
        provisionalDerived: true,
        presentationHint: {
          skillId: 10101042,
          controlId: 10101042,
          formIndex: 1,
          sourceContext: { predecessorControlId: 10101005, predecessorFormIndex: 1, inputGesture: 'tap' },
          display: { familyName: '重击', variantName: '强化特殊重击', variantKey: 'enhanced-special-heavy', badge: '强特' },
        },
        startMs: 9740,
        durationMs: 3420,
        displayDurationMs: 520,
        displayNaturalDurationMs: 520,
        optimalDisplayCutoffMs: 520,
        sourceSnapshotId: live,
        timing: { source: 'cn-planning', status: 'pending', needsTimingData: true },
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: createTimelineProps({
        planningMode: true,
        compactPlanning: true,
        cnStaticHandoffCatalog: true,
        cnPlanningSourceSnapshotId: live,
        cnPlanningReport: null,
        cnPlanningReportCurrent: false,
        cnPlanningBaseline: grade4Baseline,
        cnPlanningBaselinesByCharacter: { 101010: grade4Baseline },
        durationMs,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉', role: '主输出' }],
        actions,
        selectedActionId: 'xy-h2',
      }),
    });
    await nextTick();
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => createRect(0, 0, trackWidth, 200);
    try {
      const h2Block = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="xy-h2"]');
      h2Block.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: xForMs(9740), clientY: 60 }));

      const getGhost = () => document.body.querySelector('[data-testid="cn-action-drag-ghost"]');
      const getH2Block = () => wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="xy-h2"]');

      // 1) Drag to 8860ms (+20ms after A3): snaps to earliest 8860ms, ghost & block switch to 强化重击 (强), NO 保伤待核
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(8860), clientY: 60 }));
      await nextTick();
      const markers = wrapper.findAll('[data-testid="cn-handoff-marker"]');
      expect(markers.map(m => Number(m.attributes('data-input-ms'))).sort((a, b) => a - b)).toEqual([8860, 9740]);
      expect(markers.every(m => m.attributes('data-snap-eligible') === 'true')).toBe(true);
      const ghostAtEarliest = getGhost();
      expect(ghostAtEarliest).not.toBeNull();
      expect(ghostAtEarliest.textContent).toContain('强化重击');
      expect(ghostAtEarliest.querySelector('[data-testid="cn-action-drag-ghost-form-badge"]')?.textContent).toBe('强');
      expect(ghostAtEarliest.textContent).not.toContain('保伤待核');
      expect(getH2Block().attributes('data-form-variant')).toBe('enhanced-heavy');
      expect(getH2Block().attributes('data-display-duration-ms')).toBe('1000');

      // 2) Drag to 10280ms (+1440ms inside bond): switches to 强化重击 (强)
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(10280), clientY: 60 }));
      await nextTick();
      const ghostAtLateBond = getGhost();
      expect(ghostAtLateBond?.textContent).toContain('强化重击');
      expect(ghostAtLateBond?.querySelector('[data-testid="cn-action-drag-ghost-form-badge"]')?.textContent).toBe('强');
      expect(getH2Block().attributes('data-form-variant')).toBe('enhanced-heavy');

      // 3) Drag to 9760ms (within 6px of 9740ms safe): snaps to safe 9740ms, switches to 强化特殊重击 (强特)
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(9760), clientY: 60 }));
      await nextTick();
      expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-start-ms')).toBe('9740');
      expect(wrapper.get('[data-testid="cn-action-drag-align-line"]').attributes('data-handoff-snap')).toBe('safe');
      const ghostAtSafe = getGhost();
      expect(ghostAtSafe?.textContent).toContain('强化特殊重击');
      expect(ghostAtSafe?.querySelector('[data-testid="cn-action-drag-ghost-form-badge"]')?.textContent).toBe('强特');
      expect(getH2Block().attributes('data-form-variant')).toBe('enhanced-special-heavy');
      expect(getH2Block().attributes('data-display-duration-ms')).toBe('520');

      // 4) Drag outside bond (15000ms > 14660ms): reverts to base 重击 with no badge
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: xForMs(15000), clientY: 60 }));
      await nextTick();
      const ghostOutOfBond = getGhost();
      expect(ghostOutOfBond?.querySelector('.cn-action-drag-ghost-name')?.textContent).toBe('重击');
      expect(ghostOutOfBond?.querySelector('[data-testid="cn-action-drag-ghost-form-badge"]')).toBeNull();
      expect(getH2Block().attributes('data-form-variant')).toBe('heavy');
      expect(getH2Block().attributes('data-display-duration-ms')).toBe('1120');

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      wrapper.unmount();
    }
  });
});

function createTimelineProps(overrides = {}) {
  const actions = [
    createAction({
      id: 'action-a',
      name: '普通攻击',
      actorId: 'actor-a',
      startMs: 0,
    }),
    createAction({
      id: 'action-b',
      name: '重击',
      actorId: 'actor-b',
      startMs: 1000,
    }),
  ];

  return {
    actors: [
      {
        id: 'actor-a',
        name: '末音',
        role: '主输出',
      },
      {
        id: 'actor-b',
        name: '寒悠悠',
        role: '副输出',
      },
    ],
    actions,
    damageTimeline: [],
    threeValueCurveFramework: {
      stateCurves: {
        tracks: [],
      },
    },
    durationMs: 3000,
    selectedActionId: 'action-a',
    timelineDiagnostics: {
      overlapActionIds: [],
      overlaps: [],
      overlapCount: 0,
    },
    ...overrides,
  };
}

function createEffectInterval(overrides) {
  return {
    intervalId: 'actor|actor-a|effect|interval-1',
    instanceKey: 'actor|actor-a|effect',
    effectId: 'effect',
    effectName: '状态效果',
    targetKind: 'actor',
    targetId: 'actor-a',
    targetName: '末音',
    startMs: 0,
    endMs: 1000,
    durationMs: 1000,
    startFrame: 0,
    endFrame: 60,
    sourceActionId: 'action-a',
    sourceActionIds: ['action-a'],
    lifecycleEventIds: [],
    lifecycleEvents: [],
    selectionEventId: '',
    terminationType: 'EFFECT_EXPIRED',
    activeAtScenarioEnd: false,
    persistent: false,
    initialStacks: 1,
    finalStacks: 0,
    peakStacks: 1,
    maxStacks: 1,
    refreshCount: 0,
    appliedToCalculators: false,
    ...overrides,
  };
}

function createEffectRelation(overrides) {
  return {
    status: 'satisfied',
    effectId: 'focus',
    effectName: '专注',
    sourceTimeMs: 0,
    targetTimeMs: 0,
    runtimeEventId: '',
    ...overrides,
  };
}

function createRuntimeTimelineStateCurves() {
  const actorCurve = (actorId, points = [], currentValue = 0) => ({
    actorId,
    stateMetric: { initialValue: 0, currentValue, maxValue: 1 },
    points,
  });
  const kiboCurve = (slotId, actorId, kiboId) => ({
    slotId,
    actorId,
    kiboId,
    stateMetric: { initialValue: 0, currentValue: 0, maxValue: null },
    points: [],
    trackingOnly: true,
    appliedToCalculators: false,
  });
  return {
    enemy: {
      stateMetrics: {
        hp: { initialValue: 1000, currentValue: 900, maxValue: 1000 },
        toughness: { initialValue: 100, currentValue: 80, maxValue: 100 },
      },
      points: [
        {
          sourceDeltaId: 'hp-a',
          actionId: 'action-a',
          trackKey: 'enemyHpDamage',
          timeMs: 1200,
          frameIndex: 72,
          hpDelta: 100,
          stateSnapshot: { after: { enemyHp: { currentValue: 900 } } },
        },
        {
          sourceDeltaId: 'toughness-a',
          actionId: 'action-a',
          trackKey: 'enemyToughnessDamage',
          timeMs: 1800,
          frameIndex: 108,
          toughnessDelta: 20,
          stateSnapshot: {
            after: { enemyToughness: { currentValue: 80 } },
          },
        },
      ],
    },
    resources: {
      curvesByActor: [
        actorCurve('actor-a'),
        actorCurve(
          'actor-b',
          [
            {
              sourceDeltaId: 'energy-b',
              actionId: 'action-b',
              trackKey: 'selfEnergyChange',
              timeMs: 1000,
              frameIndex: 60,
              energyDelta: 0.5,
              stateSnapshot: {
                after: { selfEnergy: { currentValue: 0.5 } },
              },
            },
          ],
          0.5
        ),
        actorCurve('actor-c'),
      ],
      curvesByKibo: [
        kiboCurve('team-slot-1', 'actor-a', 500001),
        kiboCurve('team-slot-2', 'actor-b', 500002),
        kiboCurve('team-slot-3', 'actor-c', 500003),
      ],
    },
  };
}

function createRuntimeEventContext({
  sourceDeltaId,
  statePointId,
  actionId,
  actorId = 'actor-a',
  actorName = '末音',
  trackKey,
  frameIndex = 30,
  timeMs = 500,
  hpDelta = null,
  toughnessDelta = null,
  energyDelta = null,
  stateSnapshot = null,
  hitKey = actionId === 'action-a' ? 'hit-1' : '',
  hitIndex = actionId === 'action-a' ? 1 : null,
}) {
  const row = {
    sourceDeltaId,
    actionId,
    actionName: actionId === 'action-a' ? '普通攻击' : '重击',
    actorId,
    actorName,
    hitKey,
    hitIndex,
    trackKey,
    layerKey: 'applied',
    frameIndex,
    timeMs,
    hpDelta,
    toughnessDelta,
    energyDelta,
    stateSnapshot,
  };
  return { statePointId, row, point: { ...row } };
}

function createInjectedMainFlowCommandSurface() {
  return {
    createRuntimeStatePointFlowAction(options = {}) {
      return {
        kind: 'select-runtime-state-point',
        source: 'timeline-surface-test',
        actionId: options.actionId ?? options.detail?.actionId ?? '',
        statePointId:
          options.statePointId ?? options.detail?.statePointId ?? '',
        payload: options.payload ?? null,
        canRun: Boolean(options.statePointId ?? options.detail?.statePointId),
      };
    },
  };
}

function getLastDispatchedFlowAction(wrapper) {
  const events = wrapper.emitted('dispatch-flow-action') ?? [];
  return events.at(-1)?.[0] ?? null;
}

function createAction({ id, name, actorId, startMs }) {
  return {
    id,
    name,
    type: 'skill',
    actorId,
    actor: {
      id: actorId,
      name,
    },
    startMs,
    durationMs: 900,
  };
}

function createRect(left, top, width, height) {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  };
}
