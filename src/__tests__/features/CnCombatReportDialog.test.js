import {it,expect,vi} from 'vitest';
import {mount} from '@vue/test-utils';
import CnCombatReportDialog from '../../features/workbench/CnCombatReportDialog.vue';
it('compares current fixed-window values beside the cutscene-adjusted values', async () => {
  const firstLethal = { elapsedMs: 16420, campaignMs: 9230 };
  const report = {
    identity: { dataBuild: '3217420' }, actions: [], snapshots: [], unhandled: {}, effects: {},
    fixedBossMetrics: { fixedWindowDps: { defaultWindowMs: 15000 } },
    clockTrace: { source: 'predicted' },
    metricsByBasis: {
      elapsed: { observationMs: 20000, firstLethal, windows: [
        { durationMs: 5000, status: 'complete', hpDamage: 900, dps: 82 },
        { durationMs: 15000, status: 'complete', hpDamage: 2300, dps: 105 },
      ] },
      campaign: { observationMs: 12810, firstLethal, pausedMs: 7190, windows: [
        { durationMs: 5000, status: 'complete', hpDamage: 1700, dps: 152 },
        { durationMs: 15000, status: 'incomplete', hpDamage: null, dps: null },
      ] },
    },
  };
  const wrapper = mount(CnCombatReportDialog, { props: { report }, global: { stubs: { Teleport: true } } });
  const get = id => wrapper.get(`[data-testid="${id}"]`);
  expect(get('cn-report-clock-source').text()).toBe('原表估算');
  expect(get('cn-report-clock-paused').text()).toContain('7.190');
  expect(get('cn-report-elapsed-lethal').text()).toBe('16.420 秒');
  expect(get('cn-report-campaign-lethal').text()).toBe('9.230 秒');
  const windows = get('cn-report-clock-windows');
  expect(windows.get('[data-window-ms="5000"] [data-clock-basis="elapsed"]').text()).toContain('82.000');
  expect(windows.get('[data-window-ms="5000"] [data-clock-basis="campaign"]').text()).toContain('152.000');
  expect(windows.get('[data-window-ms="15000"] [data-clock-basis="campaign"]').text()).toBe('表显窗不足');
  expect(windows.get('[aria-pressed="true"]').text()).toBe('15s');
  await windows.get('[data-window-ms="5000"] button').trigger('click');
  expect(wrapper.emitted('update:windowMs')).toEqual([[5000]]);
  expect(get('cn-report-summary').find('select').exists()).toBe(false);
  wrapper.unmount();
});

it('shows captured observed metrics and the independent 11461 settlement without needing a simulation report', async () => {
  const report = {
    battle: { name: '深渊实录' },
    clockTrace: { source: 'protocol', origin: 'room-sync', settlement: { value: 35, unit: 's' } },
    metricsByBasis: {
      elapsed: { observationMs: 38750, observedDps: 213 },
      campaign: { observationMs: 30680, observedDps: 272, pausedMs: 8070 },
    },
  };
  const wrapper = mount(CnCombatReportDialog, { props: { report, recovered: true }, global: { stubs: { Teleport: true } } });
  const get = id => wrapper.get(`[data-testid="${id}"]`);
  expect(get('cn-report-clock-source').text()).toBe('实录同步');
  expect(get('cn-report-campaign-dps').text()).toBe('272.000');
  expect(get('cn-report-clock-settlement').text()).toContain('11461 结算参考 · 35 秒');
  expect(wrapper.text()).toContain('正式开表时刻未记录');
  expect(wrapper.find('[data-testid="cn-report-layer2"]').exists()).toBe(false);
  await get('cn-report-open-raw-replay').trigger('click');
  expect(wrapper.emitted('open-replay-log')).toHaveLength(1);
  wrapper.unmount();
});

it('shows a pet return and the rejected enemy element as two separate events',()=>{
 const contact={policy:'source-pet-owner-capsule-probe',type:18,passed:true,timeMs:2760,bulletInstanceId:'returning',
  branchIndex:1,index:1,targetIds:['pet:1']};
 const report={identity:{rulesetId:'cn-pc-1.0.0.30'},actions:[],snapshots:[],unhandled:{},
  bulletPoses:[{bulletInstanceId:'returning'}],bulletSpatialConditions:[{...contact,passed:false,timeMs:2740},contact,{...contact,timeMs:2780}],
  nativePets:{instances:[{instanceId:'pet:1',ownerActorId:'actor:1',name:'小黑小白',petLevel:1}],receipts:[],stops:[]},
  effects:{targetElements:[{kind:'bullet-element-recipient-filter',eventId:'enemy-contact',elementId:500557001,
    targetKind:'enemy',targetEntityId:'target',timeMs:2480}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const returns=wrapper.get('[data-testid="cn-report-pet-return-contacts"]');
 expect(returns.findAll('tbody tr')).toHaveLength(1);
 expect(returns.get('[data-return-time-ms="2760"]').text()).toContain('小黑小白');
 const filters=wrapper.get('[data-testid="cn-report-bullet-recipient-filters"]');
 expect(filters.get('summary').text()).toContain('接收条件未满足');
 const blocked=filters.get('[data-filtered-element-id="500557001"]');
 expect(blocked.findAll('td').map(cell=>cell.text())).toEqual(['2.48','敌方目标','元素 500557001']);
 wrapper.unmount();
});

it.each([[1900340,'携带者的生命上限','药草大丰收'],[1900350,'每位受疗者的生命上限','唤灵']])('shows the native heal basis and description mismatch for after-skill entry %s',(skillEntryId,basis,absent)=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},activeLoadoutEffects:[],
  effects:{equipment:[],loadoutLifecycle:[{eventId:'after-skill',timeMs:6320,type:'EFFECT_APPLIED',actorId:'caster',targetId:'other',
    stackBefore:0,stackAfter:1,sourceIdentity:{nativeLoadoutPolicy:'source-after-skill-party-effects-reference',skillEntryId}}]}},
  wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),
  note=wrapper.get('[data-testid="cn-report-loadout-after-skill-party-effects-reference"]');
 expect(note.text()).toContain('技能实际停止时');expect(note.text()).toContain(basis);expect(note.text()).toContain('正文与效果配置存在差异');
 expect(note.text()).not.toContain(absent);if(skillEntryId===1900350)expect(note.text()).toContain('没有额外回能');
 expect(wrapper.find('[data-testid="cn-report-loadout-party-effects-reference"]').exists()).toBe(false);wrapper.unmount();
});
it('separates the shared inventory condition from the complete skill-trigger result',()=>{
 const check=count=>({elementId:650,element:'earth',count,conditionFormula:1007,formulaValue:count>1?10000:0,passed:count>1}),
  event=(id,actionId,count,passed)=>({eventId:id,actionId,actorId:'a',eventType:6,skillId:1900530,timeMs:1000,
    stoppedSkillId:actionId==='H'?10100310:10100312,nativeSkillStopPolicy:'source-main-player-stop-reference',passed,ownerElementChecks:[check(count)]}),
  report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[{id:'E',skillId:10100312},{id:'H',skillId:10100310}],snapshots:[],unhandled:{},
   activeLoadoutEffects:[],planningAdapter:{actionPresentations:{10100312:{standardName:'星鸣技'},10100310:{standardName:'重击'}}},
   effects:{loadoutLifecycle:[],equipment:[event('yes','E',2,true),event('wrong-skill','H',2,false),event('one-mark','E',1,false)]}},
  wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),section=wrapper.get('[data-testid="cn-report-loadout-owner-conditions"]'),rows=section.findAll('tbody tr');
 expect(rows).toHaveLength(3);expect(rows[0].text()).toContain('地印记');expect(rows[0].text()).toContain('星鸣技');
 expect(rows[0].attributes('data-owner-condition-passed')).toBe('true');
 expect(rows[1].text()).toContain('重击');expect(rows[1].findAll('td').slice(-2).map(c=>c.text())).toEqual(['满足','未满足']);
 expect(rows[2].findAll('td').slice(-2).map(c=>c.text())).toEqual(['未满足','未满足']);wrapper.unmount();
});
it('describes a finite owned loadout Buff without the constant-effect reinitialization warning',()=>{
 const sourceIdentity={nativeSourceClearFlags:74,nativeDurationMs:6000,nativeLoadoutPolicy:'source-self-owned-buff-before-skill-reference',skillEntryId:1900110},
  base={actionId:'enter',actorId:'a',targetId:'a',targetKind:'actor',effectId:'native-owned-buff',effectName:'充能时间',sourceIdentity,
    modifiers:[],stackBefore:0,stackAfter:1},
  report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},activeLoadoutEffects:[],
    effects:{equipment:[],loadoutLifecycle:[{...base,eventId:'applied',timeMs:5000,type:'EFFECT_APPLIED'},
      {...base,eventId:'expired',timeMs:12000,type:'EFFECT_EXPIRED',stackBefore:1,stackAfter:0}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.get('[data-testid="cn-report-loadout-owned-buff-reference"]').text()).toContain('切人未触发星携技时不会刷新');
 expect(wrapper.find('[data-testid="cn-report-loadout-source-clear-reference"]').exists()).toBe(false);
 expect(wrapper.get('[data-testid="cn-report-loadout-effects"]').text()).toContain('到期');wrapper.unmount();
});
it('shows actual equipment skill-stop conditions with standard action names and the receiving wearer',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[{id:'E',skillId:10900212}],snapshots:[],unhandled:{},
  activeLoadoutEffects:[],mainSkillLifecycles:[{actionId:'E',skillId:10900212,termination:'configured-frame-count',playerStopApplied:true,stoppedAtMs:5300}],
  planningAdapter:{actionPresentations:{10900212:{standardName:'星鸣技',name:'火焰缎带'}}},
  playerSwitchState:{roster:[{actorId:'ruby',displayName:'红宝石'}],requests:[]},
  effects:{loadoutLifecycle:[],equipment:[{eventId:'actual-stop',eventType:6,actorId:'ruby',actionId:'E',timeMs:5300,
   nativeSkillStopPolicy:'source-main-player-stop-reference',stoppedSkillId:10900212,passed:true}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),section=wrapper.get('[data-testid="cn-report-loadout-skill-stops"]');
 expect(section.text()).toContain('提前取消');const row=section.get('[data-skill-stop-passed="true"]');
 expect(row.text()).toContain('5.3');expect(row.text()).toContain('红宝石');expect(row.text()).toContain('星鸣技');expect(row.text()).not.toContain('火焰缎带');
 expect(row.findAll('td').at(-1).text()).toBe('满足');wrapper.unmount();
});
it('updates event values, markers and nearby sources while retaining static paths, then refreshes a replacement report',async()=>{
 const state=hp=>({enemyHp:{currentValue:hp},enemyToughness:{currentValue:100},selfEnergy:{currentValue:20}});
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],unhandled:{programOperations:[{id:'old-source'}]},
  snapshots:[{timeMs:0,actionId:'first',trackKey:'enemyHpDamage',before:state(1000),after:state(900)},
   {timeMs:100,actionId:'second',trackKey:'enemyHpDamage',before:state(900),after:state(800)}],
  effects:{counters:[{id:'counter',elementId:1,effectName:'测试资源',timeMs:0,before:0,after:1,maxStacks:18}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const firstPath=wrapper.get('svg path').attributes('d');
 expect(wrapper.get('svg line').attributes('x1')).toBe('0');
 expect(wrapper.findAll('[data-testid="cn-report-event-detail"] details')).toHaveLength(1);
 await wrapper.get('input[type="range"]').setValue('1');
 expect(wrapper.get('[data-testid="cn-report-event-detail"] p').text()).toContain('second');
 expect(wrapper.get('[data-testid="cn-report-event-detail"] tbody tr td:last-child').text()).toBe('-100');
 expect(wrapper.get('svg path').attributes('d')).toBe(firstPath);expect(wrapper.get('svg line').attributes('x1')).toBe('800');
 expect(wrapper.findAll('[data-testid="cn-report-event-detail"] details')).toHaveLength(0);
 const next=structuredClone(report);next.snapshots[1].actionId='updated';next.snapshots[1].after=state(600);
 next.effects.counters[0].timeMs=100;next.effects.counters[0].after=3;next.unhandled.programOperations=[{id:'new-source'}];
 await wrapper.setProps({report:next});
 expect(wrapper.get('input[type="range"]').element.value).toBe('0');
 await wrapper.get('input[type="range"]').setValue('1');
 expect(wrapper.get('[data-testid="cn-report-event-detail"] p').text()).toContain('updated');
 expect(wrapper.get('svg path').attributes('d')).not.toBe(firstPath);
 expect(wrapper.get('[data-testid="cn-report-native-counters"] > details > pre').text()).toContain('"after": 3');
 expect(wrapper.get('[data-testid="cn-report-event-detail"] details pre').text()).toContain('"after": 3');
 expect(wrapper.text()).toContain('new-source');expect(wrapper.text()).not.toContain('old-source');wrapper.unmount();
});
it('shows the actual receiving Hero and field state for mark-triggered equipment without inventing a field gate',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},activeLoadoutEffects:[],
  planningAdapter:{loadoutEffects:[]},playerSwitchState:{roster:[{actorId:'lan',displayName:'兰香子'},{actorId:'lulu',displayName:'璐璐卡'}],requests:[]},
  effects:{loadoutLifecycle:[],equipment:[{eventId:'gain',actorId:'lan',sourceActorId:'lulu',nativeElementEventId:'native-gain',eventType:10,
   elementId:350,elementTypes:[41,35,1001],timeMs:100,holderOnField:false,skillId:1901000,trigger:'source-trigger',passed:true}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),section=wrapper.get('[data-testid="cn-report-loadout-element-events"]');
 expect(section.text()).toContain('兰香子');expect(section.text()).toContain('璐璐卡');expect(section.text()).toContain('后台');expect(section.text()).toContain('冰印记');
 expect(section.get('[data-testid="cn-report-dream-field-reference"]').text()).toContain('尚未实机互证');wrapper.unmount();
});
it('keeps an unobserved native equipment end distinct from a permanent effect or a fake zero-second expiry',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},planningAdapter:{loadoutEffects:[]},
  activeLoadoutEffects:[{effectId:'native',effectName:'获取增益',targetId:'a',stacks:1,permanent:false,expiresAtMs:null}],effects:{equipment:[],loadoutLifecycle:[]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.text()).toContain('本次窗口尚未覆盖结束时点');expect(wrapper.text()).not.toContain('计划于 0 秒结束');wrapper.unmount();
});
it('shows actual loadout source evidence when the first team actor has no loadout summary',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},activeLoadoutEffects:[],planningAdapter:{genericTeam:true},
  effects:{equipment:[],loadoutLifecycle:[{eventId:'apply',effectId:'wolf',type:'EFFECT_APPLIED',timeMs:0,actorId:'a',targetId:'a',
    sourceIdentity:{nativeSourceClearFlags:74},modifiers:[{attributeId:231,valueRaw:450}]}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.get('[data-testid="cn-report-loadout-source-clear-reference"]').text()).toContain('普通切回不自动恢复');
 expect(wrapper.get('[data-testid="cn-report-loadout-source-clear-reference"]').text()).toContain('尚未实机互证');
 expect(wrapper.get('[data-testid="cn-report-loadout-mastery-sample-reference"]').text()).toContain('固定取样为1');wrapper.unmount();
});
it('keeps an equipped later actor visible before any of its conditions have triggered',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},planningAdapter:{genericTeam:true},activeLoadoutEffects:[],
  cultivationAttributes:[{actorId:'second',loadout:{components:[],sources:[],resolvedEffects:[{skillEntryId:1901200}],equipment:{items:[],mergedSkillEntries:[],setActivations:[]},soulessence:null}}],
  effects:{equipment:[],loadoutLifecycle:[]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.get('[data-testid="cn-report-loadout-effects"]').text()).toContain('来源条件触发 0 次');
 expect(wrapper.find('[data-testid="cn-report-loadout-lifecycle-source"]').exists()).toBe(true);wrapper.unmount();
});
it('keeps existing clear-zero constant effects free of unrelated departure or mastery notices',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},activeLoadoutEffects:[],planningAdapter:{loadoutEffects:[]},
  effects:{equipment:[],loadoutLifecycle:[{eventId:'apply',effectId:'wind',type:'EFFECT_APPLIED',timeMs:0,actorId:'a',targetId:'a',
    sourceIdentity:{nativeSourceClearFlags:0},modifiers:[{attributeId:53,valueRaw:1300}]}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.find('[data-testid="cn-report-loadout-source-clear-reference"]').exists()).toBe(false);
 expect(wrapper.find('[data-testid="cn-report-loadout-mastery-sample-reference"]').exists()).toBe(false);wrapper.unmount();
});
it('shows source Creator tracking and the post-exit collider state without claiming calibrated world geometry',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},
  bulletPoses:[{creatorTarget:{actorId:'xiao',geometryObserved:false}}],
  bulletCreatorTargets:[{actorId:'xiao',colliderEnabled:false,valid:true,position:{x:0,y:0,z:0},geometryObserved:false}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.get('[data-testid="cn-report-creator-target-scope"]').text()).toContain('弹体继续自身生命周期');
 expect(wrapper.get('[data-testid="cn-report-creator-target-scope"]').text()).toContain('未做实机几何校准');
 expect(wrapper.get('[data-testid="cn-report-source-poses"] details').text()).toContain('colliderEnabled');wrapper.unmount();
});
it('shows actual Ring rounds and child counts while retaining its world-pose and random-state reference boundary',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},
  playerSwitchState:{roster:[{actorId:'maple',displayName:'枫糖'}]},bulletShooters:[
   {id:'exit-ring',actorId:'maple',bornCount:5,complete:true,ring:{roundCount:5,actualBornCount:5,worldPoseObserved:false,randomStateObserved:false}},
   {id:'cancelled-ring',actorId:'maple',bornCount:5,complete:false,cancelled:true,ring:{roundCount:2,actualBornCount:1}}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-ring-shooters"]');
 expect(panel.findAll('tbody tr').map(row=>row.findAll('td').map(c=>c.text()))).toEqual([['枫糖','5','5','已发完'],['枫糖','2','1','已取消']]);
 expect(panel.get('table').classes()).toContain('ring-shoot-table');
 expect(panel.text()).toContain('世界位置和实机随机状态尚未校准');wrapper.unmount();
});
it('shows the actual utility-action layer request without labelling the requested count as inventory growth',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},snapshots:[],unhandled:{},
  actions:[{id:'reload',actorId:'ruby',skillId:10300210}],
  planningAdapter:{actionPresentations:{10300210:{standardName:'重击'}}},
  playerSwitchState:{roster:[{actorId:'ruby',displayName:'红宝石'}]},effects:{counters:[],layers:[
   {id:'reload-layer',kind:'native-layer-control',actorId:'ruby',actionId:'reload',timeMs:12460,
    elementId:103002244,amount:{value:6},applied:true,layerTargets:[{elementId:103002047,effectName:'buff资源 换弹 pre_model'}]},
   {id:'rejected-layer',kind:'native-layer-control',actorId:'ruby',actionId:'reload',timeMs:12460,
    elementId:103002410,applied:false,reason:'condition',layerTargets:[{elementId:103002411,effectName:'buff资源 换弹 pre_model'}]}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const panel=wrapper.get('[data-testid="cn-report-layer-control-requests"]'),rows=panel.findAll('tbody tr');
 expect(rows).toHaveLength(2);expect(rows[0].findAll('td').map(cell=>cell.text())).toEqual(['12.46','红宝石 · 重击','换弹','6','已处理']);
 expect(rows[1].findAll('td').at(-1).text()).toBe('条件未满足');expect(panel.text()).toContain('实际持有量');
 wrapper.unmount();
});
it('shows the actual final enemy shield separately from actor shields and HP',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},
  enemyShields:{finalState:[{id:'target-reference',kind:'value',remaining:7000}],history:[]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-enemy-shields"]');
 expect(panel.text()).toContain('观察终点');expect(panel.text()).toContain('真实伤害直接扣生命');
 expect(panel.get('[data-enemy-shield-id="target-reference"]').attributes('data-shield-remaining')).toBe('7000');
 expect(JSON.parse(panel.get('[data-testid="cn-report-enemy-shield-source"] pre').text())).toEqual(report.enemyShields);wrapper.unmount();
});
it('explains that the six-string BeforeDamage property participates in the triggering critical decision',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},activeHeroGradeEffects:[],
  effects:{heroGradeElements:[{id:'before',operation:'before-damage',triggerElementId:101010222,admitted:true,
   calculationPhase:'before-output',affectsTriggeringOutput:true}],heroGradeLifecycle:[]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),section=wrapper.get('[data-testid="cn-report-grade-six-effects"]');
 expect(section.text()).toContain('超限会心率参与触发当次的判定');expect(section.text()).toContain('伤害前触发 1 次');wrapper.unmount();
});
it('distinguishes enemy loadout recipients from the source Hero for active and expired effects',()=>{
 const life=[{eventId:'shadow',effectId:'shadow-effect',actorId:'falan',targetId:'boss',targetKind:'enemy',timeMs:100,
  type:'EFFECT_APPLIED',stackBefore:0,stackAfter:1,effectName:'隙间锐影',modifiers:[{attributeId:202,bucket:'dynamicExtra',valueRaw:3000,propertyTags:[]}]},
  {eventId:'cuofeng',effectId:'cuofeng-effect',actorId:'falan',targetId:'falan',targetKind:'actor',timeMs:100,
   type:'EFFECT_APPLIED',stackBefore:0,stackAfter:1,effectName:'摧锋',modifiers:[]}],
  report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},planningAdapter:{loadoutEffects:[]},
   passiveStartup:[{actorId:'falan',characterName:'法兰塔'}],effects:{equipment:[],loadoutLifecycle:life},
   activeLoadoutEffects:[{effectId:'shadow-effect',effectName:'隙间锐影',targetId:'boss',targetKind:'enemy',stacks:1,expiresAtMs:24100}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-loadout-effects"]');
 expect(panel.findAll('tbody tr').map(row=>row.findAll('td').slice(2,4).map(cell=>cell.text())))
  .toEqual([['法兰塔','敌方目标'],['法兰塔','法兰塔']]);
 expect(panel.text()).toContain('隙间锐影 · 弱点伤害倍率 +30% → 敌方目标：1层');
 expect(panel.text()).not.toContain('原生属性 202');wrapper.unmount();
});
it('shows the actual per-event target condition rather than the final Boss state',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},
  planningAdapter:{loadoutEffects:[]},activeLoadoutEffects:[],targetWeakBreak:{transitions:[],elementTransitions:[{elementId:40,name:'破绽'}]},
  effects:{loadoutLifecycle:[],equipment:[
   {eventId:'before',actorId:'a',timeMs:100,passed:false,targetElementChecks:[{elementId:40,targetId:'boss',count:0,passed:false}]},
   {eventId:'present',actorId:'a',timeMs:200,passed:true,targetElementChecks:[{elementId:40,targetId:'boss',count:1,passed:true}]},
   {eventId:'consumed',actorId:'a',timeMs:220,passed:false,targetElementChecks:[{elementId:40,targetId:'boss',count:0,passed:false}]}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),table=wrapper.get('[data-testid="cn-report-loadout-target-conditions"]');
 expect(table.findAll('tbody tr').map(row=>row.findAll('td').map(cell=>cell.text()).slice(3))).toEqual([
  ['破绽','0','未满足'],['破绽','1','满足'],['破绽','0','未满足']]);wrapper.unmount();
});
it('retains both source profiles when one hit satisfies two target-dependent loadout rules',async()=>{
 const refs=[{skillId:10,displayName:'昂扬巡礼'},{skillId:20,displayName:'破坏大王'}],
  event=skillId=>({eventId:'same-hit',skillId,trigger:`source-${skillId}`,actorId:'a',timeMs:200,passed:true,
   targetElementChecks:[{elementId:40,targetId:'boss',count:1,passed:true}]}),
  report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},planningAdapter:{loadoutEffects:[]},activeLoadoutEffects:[],
   cultivationAttributes:[{actorId:'a',loadout:{sources:[],components:[],equipment:{items:[]},effectReferences:refs}}],
   effects:{loadoutLifecycle:[],equipment:[event(10),event(20)]}};
 const warnings=[],wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true},config:{warnHandler:message=>warnings.push(message)}}});
 await wrapper.setProps({report:{...report,effects:{...report.effects,equipment:[event(20),event(10)]}}});
 const rows=wrapper.get('[data-testid="cn-report-loadout-target-conditions"]').findAll('tbody tr');
 expect(rows).toHaveLength(2);expect(rows.map(row=>row.findAll('td')[2].text())).toEqual(['破坏大王','昂扬巡礼']);
 expect(warnings.filter(message=>message.includes('Duplicate keys'))).toEqual([]);wrapper.unmount();
});
it('uses a proven semantic owner standard name for unnamed charged successors while preserving known actual kinds',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},
  planningAdapter:{actions:[{actionId:'H',skillId:10}],actionPresentations:{10:{standardName:'重击',name:'蓄力'},2:{standardName:'普攻',name:'普通第二段'}}},
  triggeredSkillGroups:[{actionId:'H',sourceActionIds:['H','shot','early']}],mainSkillLifecycles:[
   {actionId:'H',skillId:42,termination:'source-input-interruption'},
   {actionId:'shot',skillId:43,termination:'configured-frame-count'},
   {actionId:'early',skillId:2,termination:'configured-frame-count'},
   {actionId:'unknown',skillId:999,termination:'configured-frame-count'}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.get('[data-life-action-id="shot"] strong').text()).toBe('重击');
 expect(wrapper.get('[data-life-action-id="early"] strong').text()).toBe('普攻');
 expect(wrapper.get('[data-life-action-id="unknown"] strong').text()).toBe('动作');wrapper.unmount();
});
it('shows an already automatic follow-up independently of the later key-up and preserves real cancellation',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},chargingInputs:[
  {actionId:'H',actorId:'a',mode:'explicit-duration',durationMs:1800,inputTimeMs:3280,status:'source-release-ignored',
   reason:'source-followup-started-before-release',sourceFollowupActionId:'auto-H',sourceFollowupStartedAtMs:3140}],
  actionCompletions:[{actionId:'H',status:'natural-end'}],triggeredSkillGroups:[{actionId:'H',sourceActionIds:['H','auto-H']}],
  mainSkillLifecycles:[{actionId:'H',skillId:11200110,termination:'source-input-interruption',stoppedAtMs:3140}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),row=wrapper.get('[data-charge-action-id="H"]');
 expect(row.findAll('td').at(-2).text()).toBe('3.14');expect(row.findAll('td').at(-1).text()).toBe('已自动衔接');
 expect(wrapper.text()).toContain('之后松开不再触发新的后继');expect(wrapper.text()).not.toContain('动作继续按本体执行');
 expect(wrapper.get('[data-life-action-id="H"]').findAll('td').at(-1).text()).toBe('完整衔接');wrapper.unmount();
 const cancelled={...report,chargingInputs:[{actionId:'H',actorId:'a',mode:'explicit-duration',durationMs:1800,status:'cancelled-before-release'}],
  actionCompletions:[{actionId:'H',status:'charging-cancelled'}]};
 const other=mount(CnCombatReportDialog,{props:{report:cancelled},global:{stubs:{Teleport:true}}});
 expect(other.get('[data-charge-action-id="H"]').findAll('td').at(-1).text()).toBe('蓄力取消');expect(other.text()).not.toContain('之后松开不再触发新的后继');other.unmount();
});
it('distinguishes an unavailable background key-up from the retained main skill ending naturally',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},
  chargingInputs:[{actionId:'H',actorId:'a',mode:'explicit-duration',durationMs:1800,status:'cancelled-before-release',
   reason:'input-owner-not-controlling',requestedReleaseMs:3280}],actionCompletions:[{actionId:'H',status:'charging-cancelled'}],
  mainSkillLifecycles:[{actionId:'H',skillId:11200110,termination:'configured-frame-count',stoppedAtMs:6380}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.get('[data-charge-action-id="H"]').findAll('td').at(-1).text()).toBe('蓄力取消');
 expect(wrapper.get('[data-life-action-id="H"]').findAll('td').at(-1).text()).toBe('留场结束，松手取消');wrapper.unmount();
});
it('uses source standard names and distinguishes completed follow-through from lost hits in the lifecycle table',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},
  planningAdapter:{actions:[{actionId:'E',skillId:10100312}],inputSkillNames:{10100301:'鸢回影'},actionPresentations:{
   10100343:{standardName:'星鸣技',name:'花照夜'},10100302:{standardName:'普攻',name:'鸢回影'},10100303:{standardName:'普攻',name:'鸢回影'},
   10100304:{standardName:'普攻',name:'鸢回影'},10100846:{standardName:'重击',name:'原生按键控制'}}},
  normalInputGestures:[{actionId:'control',actorId:'a',timeMs:20,stepMs:20,events:[{callback:'key-down',timeMs:0},{callback:'key-press',timeMs:20}]}],
  teamSwitches:{requests:[],foregroundWindows:[],releases:[{actionId:'exit',characterId:101003,triggerPhase:'on-exit',triggered:true,timeMs:2000}]},
  actionCompletions:[{actionId:'A2',status:'complete-follow-through',expectedHitCount:2,observedHitCount:2},
   {actionId:'A3',status:'damage-interrupted',expectedHitCount:3,observedHitCount:1},{actionId:'A4',status:'complete-follow-through',tailContinues:true},
   {actionId:'A2-switch',status:'complete-follow-through',tailContinues:false},
   {actionId:'pending',status:'unverified',expectedHitCount:null,observedHitCount:0},
   {actionId:'cancel',status:'charging-cancelled'},
   {actionId:'control',status:'complete-follow-through',completionKind:'source-control-ended',expectedHitCount:0,observedHitCount:0}],
  mainSkillLifecycles:[
   {actionId:'E',skillId:10100343,termination:'configured-frame-count'},
   {actionId:'A2',skillId:10100302,termination:'source-input-interruption'},
   {actionId:'A3',skillId:10100303,termination:'source-input-interruption'},
   {actionId:'A4',skillId:10100304,termination:'source-player-switch-stop'},
   {actionId:'A2-switch',skillId:10100302,termination:'source-player-switch-stop'},
   {actionId:'exit',skillId:10100322,termination:'configured-frame-count'},
   {actionId:'control',skillId:10100846,sourceControlOnly:true,termination:'source-input-interruption'}].map(row=>({...row,configuredFrameCount:180,finalFrame:40,stoppedAtMs:2000}))};
 report.mainSkillLifecycles.push({actionId:'pending',skillId:10100302,termination:'source-input-interruption'},
  {actionId:'cancel',skillId:10100310,termination:'source-input-interruption'},
  {actionId:'release',skillId:10100310,termination:'source-input-interruption'});
 report.actionCompletions.push({actionId:'release',status:'complete-follow-through',completionKind:'source-charging-release'});
 report.triggeredSkillGroups=[{actionId:'chain',sourceActionIds:['chain','child'],finalActionId:'child',stoppedAtMs:2000,termination:'configured-frame-count'}];
 report.mainSkillLifecycles.push({actionId:'chain',skillId:10100310,termination:'source-input-interruption'});
 report.actionCompletions.push({actionId:'chain',status:'natural-end',missingHitKeys:[]});
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const row=id=>wrapper.get(`[data-life-action-id="${id}"]`);
 expect(row('E').get('strong').text()).toBe('星鸣技');expect(row('E').get('small').text()).toBe('花照夜');
 expect(row('A2').get('strong').text()).toBe('普攻');expect(row('A2').findAll('td').at(-1).text()).toBe('完整衔接');
 expect(row('A3').findAll('td').at(-1).text()).toBe('输入打断');expect(row('A4').findAll('td').at(-1).text()).toBe('切人，尾段保留');
 expect(row('A2-switch').findAll('td').at(-1).text()).toBe('切人，命中完整');
 expect(row('pending').findAll('td').at(-1).text()).toBe('输入结束，伤害待确认');
 expect(row('cancel').findAll('td').at(-1).text()).toBe('蓄力取消');
 expect(row('control').findAll('td').at(-1).text()).toBe('控制输入结束');
 expect(row('release').findAll('td').at(-1).text()).toBe('松手衔接');
 expect(row('chain').findAll('td').at(-1).text()).toBe('完整衔接');
 expect(row('exit').get('strong').text()).toBe('退场星携');expect(row('control').get('strong').text()).toBe('普攻输入');
 expect(JSON.parse(wrapper.get('[data-testid="cn-report-main-lifecycles"] pre').text()).find(row=>row.actionId==='A2').termination).toBe('source-input-interruption');
 wrapper.unmount();
});
it('shows the complete normal short press in the original report with its persisted semantic action',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},
  playerSwitchState:{roster:[{actorId:'pepe',displayName:'佩佩'}]},normalInputGestures:[
   {actionId:'A',pressActionId:'press-A',actorId:'pepe',skillId:10100842,timeMs:6500,stepMs:20,
    events:[{callback:'key-down',timeMs:6480},{callback:'key-press',timeMs:6500,pressedTimeSeconds:Math.fround(.02)},
     {callback:'trigger-charge',timeMs:6500}]}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const panel=wrapper.get('[data-testid="cn-report-normal-input-gestures"]');
 expect(panel.get('tbody tr').findAll('td').map(cell=>cell.text())).toEqual(['佩佩','6.48','6.5','短按衔接普攻']);
 expect(panel.get('pre').text()).toContain('trigger-charge');wrapper.unmount();
});
it('shows the actual target timer hits, final HP application and counter completion in the original target report',()=>{
 const hits=[1,2,3,4].map((count,index)=>({hitKey:`timer-${count}`,actorId:'pepe',actionId:'A4',timeMs:[26740,26820,26920,27020][index],
  triggerElementId:101008023,elementId:101008022,effectName:'触发 普攻4追击',count,maximumCount:4,skillLevel:4,
  enemyHpDamage:132,appliedHpDamage:index===0?32:0,enemyToughnessDamage:25,selfEnergyChange:index===1?0:.441650390625}));
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},playerSwitchState:{roster:[{actorId:'pepe',displayName:'佩佩'}]},effects:{
  targetTimeHits:hits,targetElements:[{id:'done',kind:'target-element-remove',actorId:'pepe',timeMs:27020,elementId:101008023,reason:'source-trigger-counter-complete'}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-target-time-hits"]');
 const rows=panel.findAll('tbody tr');expect(rows).toHaveLength(4);expect(rows[0].text()).toContain('佩佩');expect(rows[3].text()).toContain('4/4');
 expect(rows[0].findAll('td').map(cell=>cell.text()).slice(3)).toEqual(['4','132','32','25','0.442']);
 expect(panel.get('[data-testid="cn-report-target-time-end"]').text()).toContain('27.02秒');
 expect(panel.get('pre').text()).toContain('source-trigger-counter-complete');wrapper.unmount();
});
it('shows native-entity healing and the actual Item area recipient in the original tables',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},
  summonedItems:[{instanceId:'coffin',actorId:'lan'}],playerSwitchState:{roster:[{actorId:'lulu',displayName:'璐璐卡'}]},effects:{
   actorHealing:[{hitKey:'heal',actorId:'coffin',targetEntityId:'coffin',sourceActorId:'lulu',timeMs:13100,generated:105,appliedHealing:0,overHeal:105}],
   layers:[{id:'area',kind:'native-item-friendly-overlap',actorId:'lulu',timeMs:13100,targetEntityInstanceIds:['coffin'],entityContacts:[{instanceId:'coffin'}]}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.get('[data-testid="cn-report-actor-healing"]').text()).toContain('召唤物');
 expect(wrapper.get('[data-testid="cn-report-actor-areas"]').text()).toContain('召唤物');wrapper.unmount();
});
it('separates a real Item death-skill start from release instead of ending its effects at the first timestamp',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},
  playerSwitchState:{roster:[{actorId:'lan',displayName:'岚'}]},summonedItems:[
   {instanceId:'coffin',actorId:'lan',nativeAgent:'CoffinItem',destroyedAtMs:21100,releasedAtMs:21260}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const cells=wrapper.get('[data-testid="cn-report-item-release"] tbody tr').findAll('td').map(cell=>cell.text());
 expect(cells).toEqual(['岚','21.1','21.26']);wrapper.unmount();
});
it('shows friendly Box recipients in the existing area report without labelling them as Boss targets',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},
  playerSwitchState:{roster:[{actorId:'star',displayName:'星临者'},{actorId:'misa',displayName:'米砂'}]},effects:{layers:[
   {id:'friends',kind:'native-friendly-overlap',actorId:'star',timeMs:740,targetEntityIds:['star','misa'],bossAdmitted:false,
    reference:{box:{size:{x:50,y:4,z:50}},geometryObserved:false}}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const panel=wrapper.get('[data-testid="cn-report-actor-areas"]');expect(panel.text()).toContain('星临者、米砂');
 expect(panel.get('pre').text()).toContain('"bossAdmitted": false');expect(panel.get('tbody tr').text()).not.toContain('Boss');wrapper.unmount();
});
it('names a real Enemy summon receiver in the existing area and property tables',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},
  summonedEnemies:[{instanceId:'npc',actorId:'lulu'}],playerSwitchState:{roster:[
   {actorId:'star',displayName:'星临者'},{actorId:'lulu',displayName:'璐璐卡'}]},effects:{layers:[
   {id:'friends',kind:'native-friendly-overlap',actorId:'star',timeMs:8740,targetEntityIds:['star'],targetEntityInstanceIds:['npc'],reference:{}},
   {id:'attack',kind:'native-property-layer-injection',actorId:'star',targetEntityId:'npc',timeMs:8740,
    elementId:199002266,effectName:'攻击 +14%',layerCount:1,applied:true,combineType:3}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 expect(wrapper.get('[data-testid="cn-report-actor-areas"] tbody').text()).toContain('星临者、璐璐卡的召唤物');
 expect(wrapper.get('[data-native-element-id="199002266"]').text()).toContain('璐璐卡的召唤物');wrapper.unmount();
});
it('shows a real failed target-marker decision even when no follow-up skill is cast',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},
  passiveStartup:[{actorId:'falan',characterName:'法兰塔'}],triggeredSkillCasts:[],effects:{layers:[
   {id:'condition',kind:'native-after-damage-skill-condition',actorId:'falan',targetEntityId:'target',timeMs:25180,elementId:111001125,
    checks:[{elementId:111001111,count:0}],passed:false}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const row=wrapper.get('[data-condition-element-id="111001125"]');expect(row.attributes('data-condition-passed')).toBe('false');
 expect(row.text()).toContain('法兰塔');expect(row.text()).toContain('缺少标记');expect(row.text()).toContain('不触发追击');
 expect(row.text()).not.toContain('尚待接入');wrapper.unmount();
});
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {processWorkbenchProjectFile} from '../../domain/workbenchProjectFileReceiver';

it('shows actual charging times, explicit cancellation and a held body without inventing a successor',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{},chargingInputs:[
  {actionId:'H',actorId:'pepe',mode:'explicit-duration',durationMs:5000,status:'source-release-resolved',inputTimeMs:11080,timeMs:11080},
  {actionId:'cancelled',actorId:'pepe',mode:'automatic-source-final-stage',durationMs:null,status:'cancelled-before-release'},
  {actionId:'held',actorId:'abi',mode:'automatic-source-hold',durationMs:null,status:'source-hold-body',stoppedAtMs:16000}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const row=wrapper.get('[data-charge-action-id="H"]');expect(row.text()).toContain('5000ms');expect(row.text()).toContain('11.08');
 expect(row.text()).toContain('已衔接后继');expect(wrapper.get('[data-charge-action-id="cancelled"]').text()).toContain('蓄力取消');
 const held=wrapper.get('[data-charge-action-id="held"]');expect(held.text()).toContain('持续原动作');expect(held.text()).toContain('按本体执行');
 expect(held.text()).not.toContain('已衔接后继');expect(held.findAll('td').slice(2,4).map(cell=>cell.text())).toEqual(['—','—']);
 wrapper.unmount();
});

it('shows a live receive-damage listener with its own lifetime without claiming that its deferred counter fired',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{layers:[
  {id:'guard',kind:'native-deferred-receive-listener',actorId:'lily',timeMs:20,elementId:102001110,eventType:3,effectName:'GPbuff，持续7秒',
   configuredDurationMs:7000,lifetime:{expiresAtMs:7040},executionDeferred:true,deferredSkillIds:[10200149]}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),row=wrapper.get('[data-trigger-element-id="102001110"]');
 expect(row.text()).toContain('受伤前监听');expect(row.text()).toContain('7秒 · 至7.04秒');expect(row.text()).toContain('受伤／反击暂缓');
 expect(row.attributes('data-execution-deferred')).toBe('true');expect(row.attributes('data-trigger-passed')).toBeUndefined();wrapper.unmount();
});

it('distinguishes receive-after listeners, real removal, timers and element-event casts',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{layers:[
  {id:'guard-after',kind:'native-deferred-receive-listener',actorId:'kat',elementId:108005109,timeMs:160,eventType:4,executionDeferred:true,configuredDurationMs:-1},
  {id:'timer',kind:'native-owner-time-trigger',actorId:'kat',elementId:108005171,timeMs:3180,passed:true,policy:'source-owner-time-once-buff-reference'},
  {id:'remove',kind:'native-source-listener-dispel',actorId:'kat',elementId:108005109,timeMs:5000},
  {id:'condition',kind:'native-owner-event-trigger',actorId:'summer',elementId:109002383,timeMs:7660,eventType:10,
   passed:false,conditionMode:2,conditionElementIds:[109002414],listenerPolicy:'source-owner-element-event-main-skill-cast-reference'}]},
  triggeredSkillCasts:[{id:'cast',triggerPhase:'event',timeMs:7660,executionStatus:'expanded-action'}]};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const rows=wrapper.findAll('[data-trigger-element-id="108005109"]');expect(rows[0].text()).toContain('受伤后监听');expect(rows[1].text()).toContain('监听移除');expect(rows[1].text()).toContain('已移除');
 expect(wrapper.get('[data-trigger-element-id="108005171"]').text()).toContain('计时触发');
 expect(wrapper.get('[data-trigger-element-id="109002383"]').text()).toContain('需未持有条件标记');
 expect(wrapper.get('[data-trigger-element-id="109002383"]').text()).toContain('条件未满足');
 expect(wrapper.get('[data-testid="cn-report-triggered-skill-casts"]').text()).toContain('元素事件派生');wrapper.unmount();
});

it('shows skill-end and lost-buff decisions with the actual FSM target rather than treating a failed condition as a trigger',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},
  passiveStartup:[{actorId:'pepe',characterName:'佩佩'},{actorId:'misa',characterName:'米砂'}],effects:{layers:[
   {id:'held',kind:'native-owner-event-trigger',actorId:'pepe',targetEntityId:'misa',timeMs:15000,eventType:12,elementId:101008194,eventElementId:101008038,
    effectName:'E技能Buff触发状态移除',targetInSkill:true,passed:false,logicalStatePolicy:'source-standing-main-player-fsm-reference'},
   {id:'end',kind:'native-owner-event-trigger',actorId:'pepe',timeMs:15500,eventType:6,elementId:101008192,effectName:'E技能Buff触发动作移除',passed:true}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-owner-event-triggers"]');
 const held=panel.get('[data-trigger-element-id="101008194"]');expect(held.text()).toContain('米砂 · 处于技能状态');expect(held.text()).toContain('条件未满足');
 expect(held.attributes('data-event-element-id')).toBe('101008038');expect(held.attributes('data-trigger-passed')).toBe('false');
 expect(panel.get('[data-trigger-element-id="101008192"]').text()).toContain('技能结束');expect(panel.text()).toContain('触发与条件来源');wrapper.unmount();
});

it('distinguishes identified hit presentation from rendered effects or additional numeric results',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{targetElements:[
    {kind:'target-presentation-source',presentationKind:'hit-flash',presentationRendered:false,numericalSideEffects:false,timeMs:100}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-target-presentation"]').text()).toContain('网页未播放这些效果，不额外产生伤害或属性变化');wrapper.unmount();
});

it('keeps the real off-field freeze rejection visible even when no freeze was applied',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{freeze:[],
    freezeAdmissions:[{elementId:112002095,timeMs:700,admitted:false,reason:'source-attacker-not-controlling'}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-freeze-rejected"]').text()).toContain('1 次冻结请求未满足施放者前台条件，未应用');wrapper.unmount();
});

it('shows actual target defense stacks and the real parent-expiry end instead of leaving a permanent reduction visible',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},passiveStartup:[{actorId:'misa',characterName:'米砂'}],
    effects:{targetElements:[{id:'first',kind:'target-property-apply',actorId:'misa',elementId:107002297,effectId:'thorn-defense',timeMs:100,
      sourceSequencePath:[5,2],after:1,effectName:'防御 -20%'},
      {id:'second',kind:'target-property-apply',actorId:'misa',elementId:107002297,effectId:'thorn-defense',timeMs:1000,sourceSequencePath:[50,2],after:2,effectName:'防御 -20%'},
      {id:'end',kind:'target-element-remove',actorId:'misa',elementId:107002297,effectId:'thorn-defense',timeMs:25000,sourceSequencePath:[1250,4],
        reason:'owned-parent-remove',parentRemovalReason:'source-lifetime'}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-target-properties"]');
  expect(panel.text()).toContain('2 次施加／刷新');expect(panel.text()).toContain('1 次结束');
  expect(panel.get('[data-target-layer-count="2"]').text()).toContain('防御 -20% × 2 层');
  expect(panel.get('[data-target-property-operation="remove"]').text()).toContain('到期结束：防御 -20% × 2 层');wrapper.unmount();
});

it('shows the actual parallel performer, original effect owner and delivered hits after a switch cutoff',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},
    passiveStartup:[{actorId:'maple',characterName:'枫糖'},{actorId:'pepe',characterName:'佩佩'}],
    deltas:[55,58].map(frame=>({actorId:'pepe',hitKey:`passive-42:frame:${frame}:instruction:5:damage:0`,trackKey:'enemyHpDamage',delta:246})),
    effects:{layers:[{id:'passive-42',kind:'native-passive-skill-start',actorId:'pepe',triggerSourceActorId:'maple',timeMs:800,
      stoppedAtMs:1800,termination:'source-empty-validity-control-change',mainSkillInterrupted:false}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const rows=wrapper.get('[data-testid="cn-report-triggered-passives"]');
  expect(rows.find('tbody tr').findAll('td').map(cell=>cell.text())).toEqual(['0.8','佩佩','枫糖','2 次／492','1.8','切人结束']);
  expect(rows.get('[data-passive-hit-count]').attributes('data-passive-hit-count')).toBe('2');wrapper.unmount();
});

it.each(['maple','pepe'])('keeps passive body counts distinct from extra source damage with performer %s',performer=>{
  const native=[55,58].map(frame=>({actorId:performer,hitKey:`passive-42:frame:${frame}:instruction:5:damage:0`,trackKey:'enemyHpDamage',delta:246}));
  const extra=native.map((row,index)=>({actorId:'maple',hitKey:`${row.hitKey}:extra:${index}`,trackKey:'enemyHpDamage',delta:13}));
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},
    passiveStartup:[{actorId:'maple',characterName:'枫糖'},{actorId:'pepe',characterName:'佩佩'}],deltas:[...native,...extra],effects:{
      layers:[{id:'passive-42',kind:'native-passive-skill-start',actorId:performer,triggerSourceActorId:'maple',timeMs:800,stoppedAtMs:1800}],
      sourceDamageEvents:extra.map((row,index)=>({hitKey:row.hitKey,actorId:'maple',triggerElementId:199008402,causedByHitKey:native[index].hitKey}))}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),row=wrapper.get('[data-testid="cn-report-triggered-passives"] tbody tr');
  expect(row.attributes('data-passive-hit-count')).toBe('2');expect(row.attributes('data-passive-extra-hit-count')).toBe('2');
  expect(row.text()).toContain('2 次／492');expect(row.text()).toContain('追加 2 次／26');wrapper.unmount();
});

it('shows actual periodic area recipients and the declared collision reference',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},passiveStartup:[
    {actorId:'maple',characterName:'枫糖'},{actorId:'misa',characterName:'米砂'}],effects:{layers:[
      {id:'check0',actorId:'maple',kind:'native-area-check',timeMs:2340,targetIds:['maple'],sourceAreaInstanceId:'Q-area'},
      {id:'check1',actorId:'maple',kind:'native-area-check',timeMs:8340,targetIds:['maple','misa'],sourceAreaInstanceId:'Q-area'},
      {id:'check2',actorId:'maple',kind:'native-area-check',timeMs:12340,targetIds:['misa'],sourceAreaInstanceId:'Q-area'}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-actor-areas"]');
  expect(panel.text()).toContain('未观测真实碰撞与地形');
  expect(panel.findAll('tbody tr').map(row=>row.findAll('td').at(-1).text())).toEqual(['枫糖','枫糖、米砂','米砂']);wrapper.unmount();
});

it('separates per-hit target conditions and Vitals consumption from permanent actor properties',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],unhandled:{},
    passiveStartup:[{actorId:'summer',characterName:'夏儿'}],targetWeakBreak:{state:'none',currentPoint:25,maximumPoint:25,
      reference:{weakPointElement:{elementId:40,name:'破绽'}},parameters:{breakSeconds:11,endSeconds:1},transitions:[],gaugeUpdates:[],
      elementTransitions:[{id:'point-0',timeMs:340,name:'破绽',operation:'apply'},{id:'point-1',timeMs:5420,name:'破绽',operation:'consume'}]},
    effects:{layers:[{id:'property',kind:'native-property-layer-injection',actorId:'summer',elementId:109002410,timeMs:0,
      applied:true,layerCount:1,effectName:'通用伤害增幅 +20%',calculationCondition:{policy:'source-target-element-count-on-damage',elementId:40}},
      ...[true,false].map((passed,index)=>({id:`check-${index}`,kind:'native-damage-property-condition',actorId:'summer',timeMs:5420+index*100,
        elementId:109002410,effectName:'通用伤害增幅 +20%',conditionElementId:40,count:passed?1:0,passed}))]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-native-property-layers"]').text()).toContain('按目标条件生效');
  const checks=wrapper.get('[data-testid="cn-report-damage-property-conditions"]');
  expect(checks.text()).toContain('目标持有「破绽」时');expect(checks.findAll('tbody tr').map(row=>row.findAll('td').at(-1).text())).toEqual(['本次生效','未满足']);
  expect(wrapper.get('[data-testid="cn-report-weak-point"]').text()).toContain('命中消费');wrapper.unmount();
});

it('shows accumulated consumption totals and remaining credit for the actual owner',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],unhandled:{},
    passiveStartup:[{actorId:'moyin',characterName:'末音'}],effects:{layers:[{id:'consume',kind:'native-accumulated-consume',
      actorId:'moyin',effectName:'4弦 检测消耗雷印记',timeMs:11060,element:'thunder',counted:true,triggered:true,consumedCount:2,totalCount:2,credit:1}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-accumulated-consume"] tbody tr').findAll('td').map(cell=>cell.text()))
    .toEqual(['11.06','末音','4弦 检测消耗雷印记','雷','2','2／1','已触发']);wrapper.unmount();
});

it('shows every applied member of a target property array without showing its ignored None default as a stat change',async()=>{
  const properties=[{index:0,attributeId:0,valueRaw:0,ignored:true,effectName:'空默认属性'},
    ...Array.from({length:10},(_,i)=>({index:i+1,attributeId:61+i,valueRaw:-2000,effectName:`属性${61+i}减伤 -20%`}))];
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],unhandled:{},
    passiveStartup:[{actorId:'main',characterName:'星临者'}],effects:{targetElements:[{id:'target',kind:'target-property-apply',
      actorId:'main',timeMs:280,elementId:199001217,effectName:'全属性伤害减免降低',properties}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const panel=wrapper.get('[data-testid="cn-report-target-properties"]');
  expect(panel.get('tbody tr').findAll('td').slice(0,2).map(cell=>cell.text())).toEqual(['0.28','星临者']);
  expect(panel.findAll('li')).toHaveLength(10);expect(panel.text()).toContain('等10项');
  expect(panel.text()).not.toContain('空默认属性');expect(panel.text()).not.toContain('属性0减伤');wrapper.unmount();
});

it('shows core-settled autonomous Item damage separately and keeps observed and pending switch lifecycles distinct',async()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],unhandled:{},effects:{},
    passiveStartup:[{actorId:'sif',characterName:'西芙莉雅'}],summonedItems:[{
      instanceId:'elf',actorId:'sif',actionId:null,nativeAgent:'ElfItem',lifecyclePending:true,
      motionReference:{position:{x:1.2,y:1,z:.5},cameraRotationReference:'identity-unobserved-reference'},
      motionJournal:[{kind:'summoned-motion-start'},{kind:'summoned-motion-start'}],finalPose:{position:{x:1.2,y:1,z:.5}}}],
    summonedItemSettlements:[{instanceId:'elf',actorId:'sif',nativeAgent:'ElfItem',hitCount:9,firstTimeMs:700,lastTimeMs:2900,
      totals:{enemyHpDamage:2544,enemyToughnessDamage:0,selfEnergyChange:0}}]};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-summoned-settlements"] tbody tr').findAll('td').map(cell=>cell.text()))
    .toEqual(['西芙莉雅','小精灵','9','2,544','0','0','0.7 — 2.9']);
  expect(wrapper.get('[data-testid="cn-report-summoned-settlements"]').text()).toContain('已计入总计');
  expect(wrapper.get('[data-testid="cn-report-summon-switch-pending"]').text()).toContain('不将截断时点视作实际消失时点');
  expect(wrapper.get('[data-testid="cn-report-summoned-motion"]').text()).toContain('尚未代入实机镜头朝向');
  await wrapper.setProps({report:{...report,summonedItems:[{...report.summonedItems[0],lifecyclePending:false,
    destructionReason:'observed-owner-switch',lifecycleEvidence:{kind:'user-playtest-observation'}}]}});
  expect(wrapper.find('[data-testid="cn-report-summon-switch-pending"]').exists()).toBe(false);
  expect(wrapper.get('[data-testid="cn-report-summon-switch-observed"]').text()).toContain('切人时立即消失');
  wrapper.unmount();
});

it('shows the actual Zero or hit trigger and distinguishes a background rejection from an interrupt restriction',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],
    unhandled:{actionEffects:[]},effects:{},triggeredSkillCasts:[
      {id:'zero',timeMs:60,triggerPhase:'zero',castAdmitted:true,executionStatus:'expanded-action'},
      {id:'background',timeMs:80,triggerPhase:'zero',castAdmitted:false,executionStatus:'rejected-background-owner'},
      {id:'hit',timeMs:160,castAdmitted:false,executionStatus:'rejected-current-slot'}]};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-triggered-skill-casts"]');
  expect(panel.findAll('tbody tr').map(row=>row.findAll('td').map(cell=>cell.text()))).toEqual([
    ['0.06','施加时即时派生','已执行派生'],['0.08','施加时即时派生','后台施放受限'],['0.16','命中后追击','当前技能不允许打断']]);
  wrapper.unmount();
});

it('shows actual special-stack records, capped repeats and the empty/full-candidate outcomes',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],
    unhandled:{actionEffects:[]},playerSwitchState:{roster:[{actorId:'main',displayName:'主角'}],requests:[]},effects:{layers:[
      {id:'empty',kind:'native-special-stack',actorId:'main',timeMs:100,recentElementId:0,comparisonPassed:false},
      {id:'partial',kind:'native-special-stack',actorId:'main',timeMs:200,recentElementId:750,comparisonCount:2,comparisonPassed:false},
      {id:'full',kind:'native-special-stack',actorId:'main',timeMs:300,recentElementId:150,comparisonCount:5,comparisonPassed:true,candidates:[950],selectedElementId:950},
      {id:'all-full',kind:'native-special-stack',actorId:'main',timeMs:400,recentElementId:150,comparisonCount:5,comparisonPassed:true,candidates:[],selectedElementId:null},
    ]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const panel=wrapper.get('[data-testid="cn-report-special-stacks"]'),rows=panel.findAll('tbody tr').map(row=>row.findAll('td').map(cell=>cell.text()));
  expect(rows).toEqual([
    ['0.1','主角','无历史记录','—','未触发','未触发'],
    ['0.2','主角','风','2','未触发','风 +1（上限5层）'],
    ['0.3','主角','火','5','光 +1','火 +1（上限5层）'],
    ['0.4','主角','火','5','可选类型均满层','火 +1（上限5层）'],
  ]);
  expect(panel.text()).toContain('不覆盖最近获得记录');expect(panel.text()).toContain('固定参考种子');wrapper.unmount();
});

it('shows an Own enemy-only rejection as a rejected Hero receiver rather than a simulated Boss pull',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],
    unhandled:{actionEffects:[]},playerSwitchState:{roster:[{actorId:'han',displayName:'寒悠悠'}],requests:[]},effects:{elementFilters:[
      {id:'reject',kind:'source-own-before-execute-rejected',actorId:'han',elementId:101003133,timeMs:14960,physicsExecuted:false}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const panel=wrapper.get('[data-testid="cn-report-own-admission-rejections"]');
  expect(panel.get('tbody tr').findAll('td').map(cell=>cell.text())).toEqual(['14.96','寒悠悠','101003133','敌方','本人']);
  expect(panel.text()).toContain('施加前被阵营条件拒绝');expect(panel.text()).toContain('未执行位移或物理碰撞');wrapper.unmount();
});
it('distinguishes the Light acquiring Hero from the actual triggering teammate and keeps older missing identity explicit',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],
    unhandled:{actionEffects:[]},playerSwitchState:{roster:[{actorId:'maple',displayName:'枫糖'},{actorId:'xiao',displayName:'涂山小玉'}],requests:[]},
    effects:{sourceLightHits:[{id:'new',actorId:'xiao',acquisitionActorId:'maple',timeMs:6200,count:2},
      {id:'old',actorId:'xiao',timeMs:11200,count:1}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-shared-light"]');
  expect(panel.findAll('tbody tr').map(row=>row.findAll('td').map(cell=>cell.text()))).toEqual([
    ['6.2','涂山小玉','枫糖','2'],['11.2','涂山小玉','未记录','1']]);
  expect(panel.text()).toContain('初次获得即可触发');expect(panel.text()).toContain('队员共享这次机会');wrapper.unmount();
});

it('keeps an Enemy lifecycle report visibly distinct from complete summon combat',async()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],
    unhandled:{actionEffects:[]},effects:{},summonedEnemies:[{unitId:310283,nativeEntityKind:'enemy',mechanicsComplete:false,combatWorldIntegrated:false}]};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const panel=wrapper.get('[data-testid="cn-report-summoned-enemies"]');
  expect(panel.text()).toContain('相关待确认项未计入完整伤害');expect(panel.text()).toContain('310283');
  wrapper.unmount();
  const integrated=mount(CnCombatReportDialog,{props:{report:{...report,summonedEnemies:report.summonedEnemies.map(entity=>({...entity,referenceDamageIntegrated:true}))}},global:{stubs:{Teleport:true}}});
  expect(integrated.get('[data-testid="cn-report-summoned-enemies"]').text()).toContain('当前观察窗内的召唤伤害已接入最终扣血');
  expect(integrated.get('[data-testid="cn-report-summoned-enemies"]').text()).toContain('观察终点之后的攻击未计入');
  integrated.unmount();
});

it('shows the moving summon source and its actual observed position without claiming real collision geometry',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],
    unhandled:{actionEffects:[]},effects:{},playerSwitchState:{roster:[{actorId:'lulu',displayName:'璐璐卡'}]},summonedItems:[{
      instanceId:'item',actorId:'lulu',motionReference:{position:{x:0,y:0,z:3}},finalPose:{position:{x:0,y:0,z:2.100003}},
      motionJournal:Array.from({length:20},()=>({kind:'summoned-motion-start'}))}]};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const panel=wrapper.get('[data-testid="cn-report-summoned-motion"]');
  expect(panel.text()).toContain('平地、无障碍');expect(panel.text()).toContain('未代入真实地形');
  expect(panel.get('tbody tr').findAll('td').map(cell=>cell.text())).toEqual(['璐璐卡','20','0, 0, 3','0, 0, 2.1']);
  wrapper.unmount();
});

it('shows that a parsed target pull retains the fixed Boss position assumption',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],
    unhandled:{actionEffects:[]},effects:{targetElements:[{id:'pull',kind:'target-displacement-fixed-reference',timeMs:0,positionApplied:false}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-fixed-target-displacement"]').text()).toContain('Boss 位置保持不变');
  wrapper.unmount();
});

it('accepts an explicitly unfinished behavior summon report and shows its damage warning',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6'},
    actions:[{id:'E',actorId:'lan',skillId:10101412,startMs:0,endMs:1000}],deltas:[],snapshots:[],unhandled:{actionEffects:[]},effects:{},
    pendingDamageActions:[{actionId:'E',actorId:'lan',timeMs:100,reason:'summoned-behavior-combat-unimplemented'}]};
  expect(parseCnHeadlessReport(report)).toBe(report);
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-pending-damage"]').text()).toContain('完整伤害尚未确认');
  wrapper.unmount();
});

it('shows the receiving hero for healing and conditional party SP instead of leaving cross-actor amounts unnamed',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6',mechanicsBuild:'2160028'},
    actions:[],deltas:[],snapshots:[],unhandled:{actionEffects:[]},playerSwitchState:{roster:[
      {actorId:'lulu',displayName:'璐璐卡'},{actorId:'xiao',displayName:'涂山小玉'}],requests:[]},effects:{
      actorHealing:[{hitKey:'heal',actorId:'xiao',timeMs:100,generated:600,appliedHealing:0,overHeal:600},
        {hitKey:'periodic',actorId:'xiao',sourceActorId:'lulu',timeMs:2100,generated:43,appliedHealing:43,overHeal:0,elementId:112002041,timeTrigger:{elementId:112002125,count:2}}],
      ownSpRecovery:[{id:'sp',actorId:'lulu',timeMs:100,admitted:true,delta:5,effectName:'额外回能'}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-actor-healing"] tbody tr').findAll('td').map(cell=>cell.text())).toEqual(['0.1','涂山小玉','涂山小玉','600','0','600']);
  const periodic=wrapper.get('[data-time-trigger-id="112002125"]');
  expect(periodic.text()).toContain('璐璐卡 · 周期回血 · 第2次');expect(periodic.findAll('td')[2].text()).toBe('涂山小玉');
  expect(wrapper.get('[data-testid="cn-report-own-sp"] tbody tr').findAll('td').map(cell=>cell.text())).toEqual(['0.1','璐璐卡','额外回能','满足','5']);
  wrapper.unmount();
});

it('names the actual receiving team member for cross-actor properties while keeping Item instances distinct',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6',mechanicsBuild:'2160028'},
    actions:[],deltas:[],snapshots:[],unhandled:{actionEffects:[]},summonedItems:[{instanceId:'item'}],
    playerSwitchState:{roster:[{actorId:'a',displayName:'莉莉'},{actorId:'b',displayName:'涂山小玉'}],requests:[]},
    effects:{layers:['a','b','item'].map((targetEntityId,index)=>({id:`property-${index}`,kind:'native-property-layer-injection',
      actorId:'a',targetEntityId,timeMs:100,attributeId:22,effectName:'伤害减免 +19%',layerCount:1,combineType:1,applied:true}))}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.findAll('[data-testid="cn-report-native-property-layers"] tbody tr').map(row=>row.findAll('td')[1].text())).toEqual(['莉莉','涂山小玉','召唤物']);
  wrapper.unmount();
});

it('shows recorded property expiry and dispel at their actual time and recipient',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],unhandled:{},
    playerSwitchState:{roster:[{actorId:'a',displayName:'米蒂'},{actorId:'b',displayName:'涂山小玉'}],requests:[]},effects:{layers:[
      ...['a','b'].map(targetEntityId=>({id:`apply-${targetEntityId}`,kind:'native-property-layer-injection',actorId:'a',targetEntityId,
        timeMs:1920,elementId:108003181,sourceSequencePath:[96,2],effectName:'雷属性伤害增幅 +20%',applied:true,layerCount:1,combineType:3})),
      {id:'dispel-b',kind:'native-counter-dispel',actorId:'a',targetEntityId:'b',timeMs:16200,sourceSequencePath:[810,4,1],elementId:108003184,elementIds:[108003181],applied:true},
      {id:'expire-a',kind:'native-element-expiry',actorId:'a',targetEntityId:'a',timeMs:20000,elementId:108003181,applied:true},
      {id:'unrelated',kind:'native-counter-dispel',actorId:'a',targetEntityId:'a',timeMs:21000,elementId:999,elementIds:[888],applied:true}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const rows=wrapper.findAll('[data-native-property-operation="remove"]');expect(rows).toHaveLength(2);
  expect(rows[0].findAll('td').map(cell=>cell.text())).toEqual(['16.2','涂山小玉','移除：雷属性伤害增幅 +20%','—','来源驱散']);
  expect(rows[1].findAll('td').map(cell=>cell.text())).toEqual(['20','米蒂','移除：雷属性伤害增幅 +20%','—','到期结束']);
  wrapper.unmount();
});

it('shows a direct action dispel in the same property table as its native stack application',()=>{
 const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],unhandled:{},
  playerSwitchState:{roster:[{actorId:'moyin',displayName:'末音'}]},effects:{layers:[
   {id:'crystal',kind:'native-property-layer-injection',actorId:'moyin',timeMs:860,elementId:109001372,
    effectName:'超限强度 +200',applied:true,layerCount:1,combineType:4}],counterDispels:[
   {id:'Q-clear',kind:'native-counter-dispel',actorId:'moyin',targetEntityId:'moyin',actionId:'Q',timeMs:8560,
    elementId:109001375,elementIds:[109001372],applied:true},
   {id:'later-empty-sweep',kind:'native-counter-dispel',actorId:'moyin',targetEntityId:'moyin',actionId:'later-Q',timeMs:20000,
    elementId:109001375,elementIds:[109001372],applied:true}]}};
 const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
 const rows=wrapper.findAll('[data-native-property-operation="remove"]');expect(rows).toHaveLength(1);
 expect(rows[0].findAll('td').map(cell=>cell.text())).toEqual(['8.56','末音','移除：超限强度 +200','—','来源驱散']);
 wrapper.unmount();
});

it('shows old-holder property removal without removing the copied foreground label',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],unhandled:{},
    playerSwitchState:{roster:[{actorId:'kat',displayName:'卡塔露'},{actorId:'xiao',displayName:'涂山小玉'}],requests:[]},effects:{layers:[
      ...[['kat',0],['xiao',7700]].map(([targetEntityId,timeMs])=>({id:`def-${targetEntityId}`,kind:'native-property-layer-injection',actorId:'kat',targetEntityId,
        timeMs,elementId:108005404,effectName:'削韧效率 +15%',applied:true,combineType:3,layerCount:1})),
      {id:'old-clear',kind:'native-owned-property-remove',actorId:'kat',targetEntityId:'kat',elementId:108005404,timeMs:9520,applied:true}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const rows=wrapper.findAll('[data-native-property-operation="remove"]');expect(rows).toHaveLength(1);
  expect(rows[0].findAll('td').map(cell=>cell.text())).toEqual(['9.52','卡塔露','移除：削韧效率 +15%','—','来源移除']);
  expect(wrapper.findAll('[data-native-property-operation="apply"]').map(row=>row.findAll('td')[1].text())).toEqual(['卡塔露','涂山小玉']);wrapper.unmount();
});

it('shows the inherited property ending on its receiver when the original source leaves',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],unhandled:{},
    playerSwitchState:{roster:[{actorId:'falan',displayName:'法兰塔'},{actorId:'xiao',displayName:'涂山小玉'}],requests:[]},effects:{layers:[
      {id:'copy',kind:'native-property-layer-injection',actorId:'falan',targetEntityId:'xiao',timeMs:12200,elementId:111001059,
        effectName:'暴击伤害 +8%',applied:true,combineType:4,layerCount:1},
      {id:'clear',kind:'native-source-exit-property-clear',actorId:'falan',sourceActorId:'falan',targetEntityId:'xiao',
        elementId:111001059,timeMs:13000,applied:true,clearTrigger:'source-hero-field-exit'}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const rows=wrapper.findAll('[data-native-property-operation="remove"]');expect(rows).toHaveLength(1);
  expect(rows[0].findAll('td').map(cell=>cell.text())).toEqual(['13','涂山小玉','移除：暴击伤害 +8%','—','来源离场']);wrapper.unmount();
});

it('keeps the shared cooldown source and both actual recipients visible',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],deltas:[],snapshots:[],unhandled:{},
    playerSwitchState:{roster:[{actorId:'abi',displayName:'阿比'},{actorId:'cold',displayName:'寒悠悠'}],requests:[]},effects:{
      cooldownModifications:['abi','cold'].map((actorId,index)=>({id:`cd-${index}`,sourceActorId:'abi',actorId,timeMs:11800,slot:3,value:-3}))}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const rows=wrapper.findAll('[data-testid="cn-report-cooldown-modifications"] tbody tr');
  expect(rows.map(row=>row.findAll('td').map(cell=>cell.text()))).toEqual([
    ['11.8','阿比','阿比','星鸣技','-3'],['11.8','阿比','寒悠悠','星鸣技','-3']]);
  wrapper.unmount();
});

it('shows all current shared mark names and separates checked layers from actual removal',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6',mechanicsBuild:'2160028'},
    actions:[],deltas:[],snapshots:[],unhandled:{actionEffects:[]},effects:{consumePacks:
      [150,250,350,450,550,650,750,850,950].map((selectedElementId,index)=>({id:`check${index}`,timeMs:index*20,selectedElementId,selectedCount:1,consumedCount:0,admission:{admitted:true}}))}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const pack=wrapper.get('[data-testid="cn-report-consume-packs"]');
  const columns=pack.findAll('thead th').map(cell=>cell.text());
  const rows=pack.findAll('tbody tr');
  expect(rows.map(row=>row.findAll('td')[columns.indexOf('选中印记')].text())).toEqual(['火','雷','冰','暗','木','地','风','水','光']);
  expect(rows.every(row=>row.findAll('td')[columns.indexOf('选中／扣除')].text()==='1 / 0')).toBe(true);
});
it('does not label an admitted own check with an empty executed-target list as a target hit',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6',mechanicsBuild:'2160028'},
    actions:[],deltas:[],snapshots:[],unhandled:{actionEffects:[]},effects:{consumePacks:[{id:'check',timeMs:100,
      selectedElementId:650,selectedCount:2,consumedCount:0,hasExecutedTarget:false,admission:{admitted:true}}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-consume-packs"] tbody').text()).toContain('本次无目标结算');
});
it('distinguishes a positive below-threshold shared inventory from no marks',()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6',mechanicsBuild:'2160028'},
    actions:[],deltas:[],snapshots:[],unhandled:{actionEffects:[]},effects:{consumePacks:[{id:'check',timeMs:100,
      selectedElementId:null,selectedCount:0,consumedCount:0,hasExecutedTarget:true,inventory:{650:1,950:0},admission:{admitted:true}}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.get('[data-testid="cn-report-consume-packs"] tbody').text()).toContain('印记不足');
});

it('opens a CN report without replacing the project and inspects actual state events',async()=>{
  const report={kind:'cn-headless-result-report',schemaVersion:1,identity:{rulesetId:'cn-pc-0.3.0.6',dataBuild:'2243147',mechanicsBuild:'2160028'},
    actions:[{id:'E',actorId:'xiaoyu',skillId:10101012,startMs:0,endMs:1000}],deltas:[],unhandled:{actionEffects:[{sourceKey:'pending|0'}]},
    instructionCoverage:[{actionId:'E',selectedCount:10,totalCount:38,unselected:[]}],effects:{bond:[{id:'bond',timeMs:100,operation:'apply-partial'}]},
    snapshots:[{timeMs:0,before:{enemyHp:{currentValue:1000}},after:{enemyHp:{currentValue:900}}},
      {timeMs:100,before:{enemyHp:{currentValue:900}},after:{enemyHp:{currentValue:800},selfEnergy:{currentValue:3}}}]};
  const onProject=vi.fn(),onCnReport=vi.fn();
  expect(await processWorkbenchProjectFile({name:'report.json',text:async()=>JSON.stringify(report)},{onProject,onCnReport})).toBe(true);
  expect(onProject).not.toHaveBeenCalled();expect(onCnReport).toHaveBeenCalled();
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  expect(wrapper.text()).toContain('2243147');expect(wrapper.text()).toContain('10 / 38');
  await wrapper.get('input[type=range]').setValue(1);
  expect(wrapper.text()).toContain('800');
  expect(wrapper.get('[data-testid="cn-report-event-detail"]').text()).toContain('-100');
  expect(wrapper.text()).toContain('apply-partial');
  await wrapper.setProps({report:{...report,snapshots:[report.snapshots[0]]}});
  expect(wrapper.get('input[type=range]').element.value).toBe('0');
  expect(wrapper.text()).not.toContain('apply-partial');
  await wrapper.get('button').trigger('click');expect(wrapper.emitted('close')).toHaveLength(1);
  const invalid=structuredClone(report);invalid.snapshots[1].timeMs=-1;
  expect(parseCnHeadlessReport(invalid)).toBeNull();
  expect(parseCnHeadlessReport({...report,effects:{bond:{timeMs:100}}})).toBeNull();
  expect(parseCnHeadlessReport({...report,independentSkillRequests:{}})).toBeNull();
  expect(parseCnHeadlessReport({...report,rejectedDamageHits:{}})).toBeNull();
  expect(parseCnHeadlessReport({...report,recoveryItems:{}})).toBeNull();
  expect(parseCnHeadlessReport({...report,recoveryPickups:[{actionId:'missing',actorId:'xiaoyu',instanceId:'ball',timeMs:1}]})).toBeNull();
  expect(parseCnHeadlessReport({...report,rejectedDamageHits:[{actionId:'missing',actorId:'xiaoyu',hitKey:'x',timeMs:0,
    reason:'source-element-admission-rejected'}]})).toBeNull();
  expect(parseCnHeadlessReport({...report,independentSkillRequests:[{id:'bad',timeMs:100,lifecycle:{playerStoppedAtMs:99}}]})).toBeNull();
  expect(parseCnHeadlessReport({...report,inputControls:{}})).toBeNull();
  expect(parseCnHeadlessReport({...report,groundDodge:{}})).toBeNull();
  expect(parseCnHeadlessReport({...report,inputControls:{policy:'source-skill-timeline-input-reference',cameraPolicy:'source-timeline-immediate-reference',
    cameraWindows:[],ignoreWindows:[{id:'bad',startMs:0,endMs:100,blockedInputNames:'普攻',blockedUpdateTimes:[]}]}})).toBeNull();
  wrapper.unmount();
});

it('shows independent stop and removal boundaries without turning unknown completion into zero seconds', async () => {
  const request = { id: 'A4-independent', actionId: 'A4', instanceId: 'independent-1', timeMs: 960,
    instancePending: false, lifecycle: { selectedProgramCompletedAtMs: null, playerStoppedAtMs: null } };
  const report = { identity: { dataBuild: '2302423', mechanicsBuild: '2160028' }, scope: '固定面板参考，实体销毁尚未验收',
    actions: [], snapshots: [], effects: {}, unhandled: {}, independentSkillRequests: [request] };
  const wrapper = mount(CnCombatReportDialog, { props: { report }, global: { stubs: { Teleport: true } } });
  const panel = wrapper.get('[data-testid="cn-report-independent-lifecycle"]');
  expect(panel.text()).toContain('尾段完成 尚未完成');
  expect(panel.text()).toContain('播放器停止 尚未到达');
  expect(panel.text()).not.toContain('尾段完成 0');
  await wrapper.setProps({ report: { ...report, independentSkillRequests: [{ ...request,
    lifecycle: { selectedProgramCompletedAtMs: 1920, playerStoppedAtMs: 4740, playerStopApplied: true } }] } });
  const updated = wrapper.get('[data-testid="cn-report-independent-lifecycle"]');
  expect(updated.text()).toContain('4.74 秒');
  expect(updated.text()).toContain('技能状态归零');
  expect(updated.text()).toContain('移除策略与时点验收');
  wrapper.unmount();
});
it('labels a bound shared target window using its actual source name',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},cultivationAttributes:[
    {actorId:'abi',loadout:{equipment:{items:[]},effectReferences:[{skillId:1900120,displayName:'可以吃吗'}]}}],effects:{equipment:[
      {eventId:'after-H',timeMs:100,actorId:'abi',skillId:1900120,eventType:2,passed:true,
        targetElementChecks:[{elementId:899,targetId:'boss',count:1,passed:true,name:'水属性overdrive'}]}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-loadout-target-conditions"]');
  expect(panel.text()).toContain('水印记消耗窗口');expect(panel.text()).not.toContain('元素 899');wrapper.unmount();
});
it('distinguishes the after-damage retained Buff from the star-carry source-exit Buff',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{
    loadoutLifecycle:[{eventId:'training',timeMs:320,type:'EFFECT_APPLIED',effectName:'修行中',actorId:'pepe',targetId:'pepe',
      stackBefore:0,stackAfter:1,sourceIdentity:{nativeLoadoutPolicy:'source-self-owned-buff-after-damage-reference',nativeSourceClearFlags:0}}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}});
  const note=wrapper.get('[data-testid="cn-report-loadout-after-damage-buff-reference"]');
  expect(note.text()).toContain('光属性伤害结算后');expect(note.text()).toContain('仅提高后续地属性伤害');
  expect(note.text()).toContain('切人保留至Buff结束');
  expect(wrapper.find('[data-testid="cn-report-loadout-owned-buff-reference"]').exists()).toBe(false);
  wrapper.unmount();
});
it('shows shared inventory at the before-damage phase rather than as a stopped skill',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[{id:'H',actorId:'a',skillId:10900210}],snapshots:[],unhandled:{},effects:{equipment:[
    {eventId:'before-H',trigger:'source-light',timeMs:1000,actorId:'a',actionId:'H',skillId:1900650,damageSkillId:10900210,eventType:1,passed:true,
      ownerElementChecks:[{elementId:950,element:'light',count:2,passed:true}]},
    {eventId:'before-H',trigger:'source-water',timeMs:1000,actorId:'a',actionId:'H',skillId:1900650,damageSkillId:10900210,eventType:1,passed:true,
      ownerElementChecks:[{elementId:850,element:'water',count:2,passed:true}]}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-loadout-owner-conditions"]');
  expect(panel.text()).toContain('按伤害计算前的共享库存判断');expect(panel.text()).not.toContain('按技能实际结束时');
  expect(panel.get('thead').text()).toContain('触发动作');
  expect(panel.findAll('[data-owner-event-type="1"]')).toHaveLength(2);expect(panel.text()).toContain('水印记');
  const row=panel.findAll('[data-owner-event-type="1"]')[0];expect(row.text()).toContain('伤害计算前');expect(row.text()).toContain('光印记');
  expect(row.findAll('td')[5].text()).toBe('2');wrapper.unmount();
});
it('explains the actual switch-skill party effect and capped healing without claiming an unconfigured entry',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{actorHealing:[
    {hitKey:'heal',actorId:'other',sourceActorId:'caster',timeMs:5000,generated:70,appliedHealing:0,nativeBeforeSkillEffectsEventId:'dance-trigger'}],loadoutLifecycle:[
    {eventId:'dance',timeMs:5000,type:'EFFECT_APPLIED',effectName:'林间舞会',actorId:'caster',targetId:'other',stackBefore:0,stackAfter:1,
      sourceIdentity:{nativeLoadoutPolicy:'source-before-skill-party-effects-reference'}}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),note=wrapper.get('[data-testid="cn-report-loadout-party-effects-reference"]');
  expect(note.text()).toContain('未释放技能时不刷新');expect(note.text()).toContain('每位受疗者的生命上限');
  expect(note.text()).toContain('满血时实际治疗为0');wrapper.unmount();
});
it('shows the before-damage party mastery window separately from healing and shared-inventory conditions',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},effects:{loadoutLifecycle:[
    {eventId:'visitor',timeMs:380,type:'EFFECT_APPLIED',effectName:'来者何人',actorId:'caster',targetId:'other',stackBefore:0,stackAfter:1,
      modifiers:[{attributeId:229,bucket:'dynamicExtra',valueRaw:120}],
      sourceIdentity:{nativeLoadoutPolicy:'source-owner-damage-property-graph-reference',nativeDamagePropertyEventId:'damage',
        calculationPhase:'before-output',nativeDamageEffectTargetType:15}}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),note=wrapper.get('[data-testid="cn-report-loadout-before-damage-party-reference"]');
  expect(note.text()).toContain('伤害计算前');expect(note.text()).toContain('全队调谐强度');
  expect(note.text()).toContain('刷新持续时间');expect(note.text()).toContain('切人后保留');
  expect(wrapper.find('[data-testid="cn-report-loadout-party-effects-reference"]').exists()).toBe(false);wrapper.unmount();
});
it('shows the actual adding Hero and preserved expiry for both native inheritance modes',()=>{
  const report={identity:{rulesetId:'cn-pc-0.3.0.6'},actions:[],snapshots:[],unhandled:{},playerSwitchState:{roster:[
    {actorId:'miti',displayName:'米蒂'},{actorId:'moyin',displayName:'末音'},{actorId:'maple',displayName:'枫糖'}],requests:[]},effects:{layers:[
      {id:'self',kind:'native-source-element-inherited',actorId:'miti',fromActorId:'miti',targetEntityId:'moyin',attackerEntityId:'moyin',timeMs:6000,elementId:108003200,effectName:'雷伤加成',inheritType:1,expiresAtMs:25920},
      {id:'source',kind:'native-source-element-inherited',actorId:'maple',fromActorId:'maple',targetEntityId:'moyin',attackerEntityId:'maple',timeMs:8000,elementId:199008401,effectName:'星火回响',inheritType:2,expiresAtMs:null}]}};
  const wrapper=mount(CnCombatReportDialog,{props:{report},global:{stubs:{Teleport:true}}}),panel=wrapper.get('[data-testid="cn-report-inherited-effects"]');
  expect(panel.get('[data-inherit-type="1"]').text()).toContain('接手角色 · 末音');expect(panel.get('[data-inherit-type="1"]').text()).toContain('25.92');
  expect(panel.get('[data-inherit-type="2"]').text()).toContain('原添加者 · 枫糖');expect(panel.get('[data-inherit-type="2"]').text()).toContain('持续');wrapper.unmount();
});
it('lists dual-basis 击杀时间 and 击杀前 DPS in CnReportSummary while preserving fixed windows and lethal locator (WireKillTimeAndPreKillDpsUI)', () => {
  const firstLethal = { elapsedMs: 4000, campaignMs: 2500 };
  const report = {
    identity: { dataBuild: '3217420' },
    actions: [],
    snapshots: [],
    unhandled: {},
    effects: {},
    clockTrace: { source: 'predicted' },
    fixedBossMetrics: {
      observationEndMs: 30000,
      initialHp: 100000,
      fixedWindowDps: { defaultWindowMs: 30000, windows: [{ durationMs: 30000, hpDamage: 100000, dps: 3333.333 }] },
      singleBarKill: {
        status: 'killed',
        firstLethal: { timeMs: 4000, hitKey: 'h-lethal' },
        appliedTotals: { enemyHpDamage: 100000, enemyToughnessDamage: 500, selfEnergyChange: 20 },
      },
    },
    metricsByBasis: {
      elapsed: {
        observationMs: 30000,
        firstLethal,
        killHpDamage: 100000,
        killDps: 25000,
        windows: [{ durationMs: 30000, status: 'complete', hpDamage: 100000, dps: 3333.333 }],
      },
      campaign: {
        observationMs: 28500,
        pausedMs: 1500,
        firstLethal,
        killHpDamage: 100000,
        killDps: 40000,
        windows: [{ durationMs: 30000, status: 'incomplete', hpDamage: null, dps: null }],
      },
    },
  };
  const wrapper = mount(CnCombatReportDialog, { props: { report }, global: { stubs: { Teleport: true } } });
  const get = id => wrapper.get(`[data-testid="${id}"]`);
  expect(get('cn-report-clock-bases').text()).toContain('击杀时间');
  expect(get('cn-report-clock-bases').text()).toContain('击杀前 DPS');
  expect(get('cn-report-elapsed-lethal').text()).toBe('4.000 秒');
  expect(get('cn-report-campaign-lethal').text()).toBe('2.500 秒');
  expect(get('cn-report-elapsed-kill-dps').text()).toContain('25,000.000');
  expect(get('cn-report-elapsed-kill-dps').text()).toContain('实扣 100,000');
  expect(get('cn-report-campaign-kill-dps').text()).toContain('40,000.000');
  expect(get('cn-score-show-lethal').exists()).toBe(true);
  wrapper.unmount();
});

it('labels 35102511 reports as 正式服 and renders safely when report.effects is omitted', () => {
  const report = {
    identity: { build: '35102511', dataBuild: '35102511', sourceSnapshotId: 'cn-pc-35102511-planning' },
    actions: [],
    snapshots: [],
    unhandled: {},
    effects: undefined,
  };
  const wrapper = mount(CnCombatReportDialog, { props: { report }, global: { stubs: { Teleport: true } } });
  expect(wrapper.get('#cn-report-title').text()).toBe('正式服战斗报告');
  expect(wrapper.get('button[aria-label="关闭正式服报告"]').exists()).toBe(true);
  wrapper.unmount();
});
