import {it,expect} from 'vitest';
import {mount} from '@vue/test-utils';
import CnPlanningCalculationPanel from '../../features/workbench/CnPlanningCalculationPanel.vue';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
it('shows zero for an old shield-free baseline and emits the declared target shield value',async()=>{
  const baseline={...CN_PLANNING_REFERENCE_BASELINE};delete baseline.targetShieldValue;
  const wrapper=mount(CnPlanningCalculationPanel,{props:{baseline,support:{genericCharacter:true,supported:true,issues:[],skillLevels:[1]}}});
  const field=wrapper.get('[data-testid="cn-reference-target-shield"]');expect(field.element.value).toBe('0');
  await field.setValue('1000000');expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{key:'targetShieldValue',value:1000000}]);
  wrapper.unmount();
});
it('defaults to arrived-and-facing and lets the user retain strict point geometry explicitly',async()=>{
  const baseline={...CN_PLANNING_REFERENCE_BASELINE};
  const wrapper=mount(CnPlanningCalculationPanel,{props:{baseline,support:{genericCharacter:true,scope:'当前来源参考',supported:true,
    issues:[],skillLevels:[1],characterId:108002}}});
  const select=wrapper.get('[data-testid="cn-npc-combat-frame"]');expect(select.element.value).toBe('1');
  await select.setValue('0');expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{key:'npcCombatFrame',value:0}]);
  await wrapper.setProps({baseline:{...baseline,npcCombatFrame:0}});expect(select.element.value).toBe('0');
  await select.setValue('1');expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{key:'npcCombatFrame',value:1}]);
  wrapper.unmount();
});

it.each(['cn-pc-35102511-planning','cn-pc-3217420-planning'])(
  'renders and selects abyss wave targets from %s',async(sourceSnapshotId)=>{
    const baseline={...CN_PLANNING_REFERENCE_BASELINE};
    const wrapper=mount(CnPlanningCalculationPanel,{props:{sourceSnapshotId,baseline,publicSource:true,section:'target',
      support:{genericCharacter:true,supported:true,issues:[],skillLevels:[1]}}});
    try{
      const room=wrapper.get('[data-testid="cn-target-abyss-room"]');
      const bossAvailable=room.find('option[value="35400"]').exists();
      expect(bossAvailable).toBe(sourceSnapshotId==='cn-pc-35102511-planning');
      if(bossAvailable){
        await room.setValue('35400');
        const [{value}]=wrapper.emitted('update-baseline').at(-1);
        expect(value).toEqual({enemyId:400121,packId:20002019,spawnObjectId:5,level:100,abyssRoomId:35400});
        await wrapper.setProps({baseline:{...baseline,targetEnemyPreset:value}});
        expect(wrapper.get('[data-testid="cn-target-abyss-enemy"] option').text()).toBe('森彩灵蝶 · 第 1 波');

        // Rotating abyss seasons 1 & 2 expose dedicated category tabs and enemy-name search
        expect(room.find('option[value="35250"]').exists()).toBe(true);
        await room.setValue('35250');
        const [{value:s1Val}]=wrapper.emitted('update-baseline').at(-1);
        expect(s1Val).toMatchObject({level:85,abyssRoomId:35250});
        await wrapper.setProps({baseline:{...baseline,targetEnemyPreset:s1Val}});
        expect(wrapper.get('[data-testid="cn-target-abyss-enemy"] option').text()).toBe('柯瑞夏 · 第 1 波');

        await wrapper.get('[data-testid="cn-target-abyss-room-trigger"]').trigger('click');
        const tabTexts=wrapper.findAll('[role="tab"], .picker-tab, .drawer-tab, button').map(b=>b.text().trim());
        expect(tabTexts.some(t=>t.includes('汐变圜影 · 第 1 期'))).toBe(true);
        expect(tabTexts.some(t=>t.includes('汐变圜影 · 第 2 期'))).toBe(true);
        await wrapper.get('[data-testid="cn-target-abyss-room-trigger"]').trigger('click');
      }
      await room.setValue('34790');
      const [{value}]=wrapper.emitted('update-baseline').at(-1);
      await wrapper.setProps({baseline:{...baseline,targetEnemyPreset:value}});
      expect(wrapper.findAll('[data-testid="cn-target-abyss-enemy"] option').map(option=>option.text())).toEqual([
        '呼姆猴 · 第 1 波','环尾猴 · 第 1 波','火灵偶 · 第 1 波','环尾猴 · 第 2 波','焰灵偶 · 第 2 波',
      ]);
      const trigger=wrapper.get('button[aria-label="深渊目标选择"]');
      expect(trigger.text()).toContain('呼姆猴');
      await trigger.trigger('click');
      const secondWave=wrapper.findAll('[role="option"]').find(option=>option.text().includes('焰灵偶'));
      expect(secondWave?.text()).toContain('第 2 波');
      await secondWave.trigger('click');
      expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{key:'targetEnemyPreset',value:{
        enemyId:300123,packId:20000092,spawnObjectId:1500010,level:55,abyssRoomId:34790,
      }}]);
    }finally{
      wrapper.unmount();
    }
  },
);

it('hides optional first-passive toggle on live 35102511 while retaining it on legacy 3217420',()=>{
  const baseline={...CN_PLANNING_REFERENCE_BASELINE};
  const liveW=mount(CnPlanningCalculationPanel,{props:{sourceSnapshotId:'cn-pc-35102511-planning',baseline,publicSource:true,
    support:{genericCharacter:true,supported:true,issues:[],skillLevels:[1]}}});
  expect(liveW.find('[data-testid="cn-first-passive-startup"]').exists()).toBe(false);
  expect(liveW.find('[data-testid="cn-first-passive-always-on"]').text()).toContain('第一被动常驻生效');
  liveW.unmount();

  const betaW=mount(CnPlanningCalculationPanel,{props:{sourceSnapshotId:'cn-pc-3217420-planning',baseline,publicSource:true,
    support:{genericCharacter:true,supported:true,issues:[],skillLevels:[1]}}});
  expect(betaW.find('[data-testid="cn-first-passive-startup"]').exists()).toBe(true);
  expect(betaW.find('[data-testid="cn-first-passive-always-on"]').exists()).toBe(false);
  betaW.unmount();
});

it('Wave 2: renders rotating Abyss 3-choose-1 selector (default unselected), switches seasons cleanly, clears on non-rotating targets, and shows permanent 援护 description', async () => {
  const baseline = { ...CN_PLANNING_REFERENCE_BASELINE };
  const wrapper = mount(CnPlanningCalculationPanel, {
    props: {
      sourceSnapshotId: 'cn-pc-35102511-planning',
      baseline,
      publicSource: true,
      section: 'target',
      support: { genericCharacter: true, supported: true, issues: [], skillLevels: [1] },
    },
  });
  try {
    // Initially on regular target -> no rotating abyss buff picker
    expect(wrapper.find('[data-testid="cn-abyss-buff-picker"]').exists()).toBe(false);

    // 1) Select Rotating Season 1 room (35120, buffGroup 101001: 破限/叠进/奇技)
    const roomSelect = wrapper.get('[data-testid="cn-target-abyss-room"]');
    await roomSelect.setValue('35120');
    const s1Preset = wrapper.emitted('update-baseline').at(-1)[0].value;
    expect(s1Preset.abyssRoomId).toBe(35120);
    expect(s1Preset.selectedAbyssBuffId).toBeUndefined();
    await wrapper.setProps({ baseline: { ...baseline, targetEnemyPreset: s1Preset } });

    const picker = wrapper.get('[data-testid="cn-abyss-buff-picker"]');
    expect(picker.get('[data-testid="cn-abyss-buff-option-none"]').classes()).toContain('active');
    const s1Options = picker.findAll('[data-testid="cn-abyss-buff-option"]');
    expect(s1Options.map(b => b.text().trim())).toEqual(['破限', '叠进', '奇技']);
    expect(picker.get('[data-testid="cn-abyss-buff-description"]').text()).toContain('未选择房间环境增益');

    // Pick 破限 (17002100)
    await s1Options[0].trigger('click');
    const pickedS1 = wrapper.emitted('update-baseline').at(-1)[0].value;
    expect(pickedS1.selectedAbyssBuffId).toBe(17002100);
    await wrapper.setProps({ baseline: { ...baseline, targetEnemyPreset: pickedS1 } });
    expect(wrapper.get('[data-testid="cn-abyss-buff-description"]').text()).toContain('触发风、光或火属性超限时');
    expect(wrapper.get('[data-testid="cn-abyss-buff-description"]').text()).not.toMatch(/17002100/);
    // Zero native [title] attributes inside enemy config drawer (clear button uses data-cn-tooltip)
    expect(wrapper.findAll('[title]')).toHaveLength(0);

    // 2) Switch to Rotating Season 2 room (35270, buffGroup 101101: 破限/暴势/联协) -> incompatible S1 buff cleared to null
    await roomSelect.setValue('35270');
    const s2Preset = wrapper.emitted('update-baseline').at(-1)[0].value;
    expect(s2Preset.abyssRoomId).toBe(35270);
    expect(s2Preset.selectedAbyssBuffId).toBeUndefined();
    await wrapper.setProps({ baseline: { ...baseline, targetEnemyPreset: s2Preset } });

    const s2Options = wrapper.findAll('[data-testid="cn-abyss-buff-option"]');
    expect(s2Options.map(b => b.text().trim())).toEqual(['破限', '暴势', '联协']);
    await s2Options[1].trigger('click');
    const pickedS2 = wrapper.emitted('update-baseline').at(-1)[0].value;
    expect(pickedS2.selectedAbyssBuffId).toBe(17003200);
    await wrapper.setProps({ baseline: { ...baseline, targetEnemyPreset: pickedS2 } });
    expect(wrapper.get('[data-testid="cn-abyss-buff-description"]').text()).toContain('施放星鸣技或星决技后');

    // 3) Switch to Permanent room 34950 (恒溯圜影Ⅶ · 援护) -> hides 3-choose-1, clears selectedAbyssBuffId, shows permanent 援护 description
    await roomSelect.setValue('34950');
    const permPreset = wrapper.emitted('update-baseline').at(-1)[0].value;
    expect(permPreset.abyssRoomId).toBe(34950);
    expect(permPreset.selectedAbyssBuffId).toBeUndefined();
    await wrapper.setProps({ baseline: { ...baseline, targetEnemyPreset: permPreset } });

    expect(wrapper.find('[data-testid="cn-abyss-buff-picker"]').exists()).toBe(false);
    const permEnv = wrapper.get('[data-testid="cn-abyss-permanent-env"]');
    expect(permEnv.text()).toContain('援护');
    expect(permEnv.text()).toContain('20s 周期');
    expect(permEnv.text()).toContain('无来袭攻击');
    expect(permEnv.text()).not.toMatch(/1020007|17001322/);

    // 4) Switch back to regular enemy -> hides both abyss panels and drops abyss fields
    await roomSelect.setValue('');
    const regularPreset = wrapper.emitted('update-baseline').at(-1)[0].value;
    expect(regularPreset.abyssRoomId).toBeUndefined();
    expect(regularPreset.selectedAbyssBuffId).toBeUndefined();
    await wrapper.setProps({ baseline: { ...baseline, targetEnemyPreset: regularPreset } });
    expect(wrapper.find('[data-testid="cn-abyss-buff-picker"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-abyss-permanent-env"]').exists()).toBe(false);
  } finally {
    wrapper.unmount();
  }
});
