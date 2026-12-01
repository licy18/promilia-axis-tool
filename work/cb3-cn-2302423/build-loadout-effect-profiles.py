"""Audit current loadout graphs with the shared effect compiler, not old profiles.

Expression compilation is not automatic event-stream or server-init acceptance.
"""
import argparse,copy,importlib.util,json
from pathlib import Path
base=Path(__file__).resolve().parent
root=base.parents[1]
spec=importlib.util.spec_from_file_location('equipment_compiler',root/'scripts/client-equipment-effects.py')
compiler=importlib.util.module_from_spec(spec);spec.loader.exec_module(compiler)
read=lambda path:json.loads(path.read_text(encoding='utf-8'))
parser=argparse.ArgumentParser(description='复用原效果编译器，支持当前完整图的有限条目增量')
parser.add_argument('--source',type=Path)
parser.add_argument('--catalog',type=Path,help='独立客户端的装配属性和技能入口表')
parser.add_argument('--native-tables',type=Path,help='批量发现时，从同版 MMap 导出读取完整技能、等级和等级参数')
parser.add_argument('--entries',default='')
parser.add_argument('--include-sets',action='store_true',help='同时编译有限源中已读取的套装控制图')
discovery_mode=parser.add_mutually_exclusive_group()
discovery_mode.add_argument('--discover-skill-properties',action='store_true',help='从当前控制清单批量发现普通技能属性图，不需要逐条指定灵子或套装')
discovery_mode.add_argument('--discover-native-team-effects',action='store_true',help='按原始根批量发现原生队伍效果并汇总机制形状')
discovery_mode.add_argument('--discover-fixed-boss-effects',action='store_true',help='为无来袭且无出战奇波的固定场景识别完整来源中的空分支')
parser.add_argument('--out',type=Path)
parser.add_argument('--source-exit-reference',action='store_true',help='当前Self/Awary完整图绑定原来源离场执行参考')
parser.add_argument('--owner-common-reference',action='store_true',help='有限当前共同Stack条件交原生Self查询，保持来源身份')
parser.add_argument('--before-damage-reference',action='store_true',help='当前完整伤前Self查询或全队属性交原生队列')
parser.add_argument('--target-condition-reference',action='store_true',help='伤后条件显式绑定当前共享目标窗口定义')
parser.add_argument('--accumulated-consume-reference',action='store_true',help='当前装配的独立累计消费根交现有原生Player监听器')
parser.add_argument('--after-skill-property-reference',action='store_true',help='普通结束属性交现有原生停止回执与缩放寿命')
parser.add_argument('--before-skill-property-reference',action='store_true',help='重击开始属性交原生技能回执与元素时钟')
args=parser.parse_args()
discover=args.discover_skill_properties or args.discover_native_team_effects or args.discover_fixed_boss_effects
if discover and (not args.source or not args.out or args.entries):
    parser.error('批量发现需要当前控制图及单独输出路径，直接从控制清单选择条目')
if args.before_damage_reference and not args.source:raise ValueError('伤前属性需要当前完整图')
selected={int(value) for value in args.entries.split(',') if value}
source=read(args.source or base/'loadout-native-sources-2302423.json')
catalog=read(args.catalog or root/'src/data/cnPlanningLoadoutCatalog.json')
mechanics_build=catalog['build']
public_intake=mechanics_build=='3217420'
if public_intake:
    if (not args.source or not args.native_tables or source.get('build')!=mechanics_build or
        source.get('sourceSnapshotId')!=catalog['sourceSnapshotId'] or source.get('dataBuild')!=catalog['dataBuild']):
        raise ValueError('公测装配需要同版控制、元素、公式及原生表')
    source={**source,'objects':source['records']}
    if any(formula.get('build')!=mechanics_build for formula in source['formulaPrograms']):
        raise ValueError('公测效果公式版本不一致')
elif args.source:
    registry=read(root/'src/data/cnPlanningSourceProfiles.json')
    current=next(p for p in registry['profiles'] if p['id']==registry['currentSnapshotId'])
    if (not (selected or discover) or source.get('sourceBuild')!=current['dataBuild'] or
        current['templateSourceSnapshotId']!=catalog['sourceSnapshotId'] or
        current['contentReuse']['policy']!='decoded-containers-byte-identical'):raise ValueError('当前有限图需要明确条目及已有内容复用声明')
    formula_source=read(root/'src/data/generated/cn-character-sources/cnCharacterSource_101010.json')
    if formula_source['sourceSnapshotId']!=current['id']:raise ValueError('current formula source mismatch')
    source={**source,'dataBuild':source['sourceBuild'],'sourceSnapshotId':current['id'],
            'objects':source['records'],'formulaPrograms':formula_source['formulas']}
else:
    if source['dataBuild']!='2302423' or source['sourceSnapshotId']!=catalog['sourceSnapshotId']:raise ValueError('mixed loadout profile source')
key=lambda ref:ref['assetPath']+'|'+ref['localId']
objects={key(o['source']):o for o in source['objects']}
controls={c['controlId']:c for c in source['controls']}
programs={p['id']:p for p in source['formulaPrograms']}
owner_definitions=[]
target_definitions=[]
if public_intake:
    target_definitions=source['targetDefinitions']
    owner_definitions=source['ownerDefinitions']
elif args.target_condition_reference or args.discover_native_team_effects:
    if not args.source:raise ValueError('目标条件只绑定当前有限图')
    target_source=read(root/'fixtures/client-intake/cn-target-consume-windows-2451868.json')
    if target_source['sourceSnapshotId']!=current['id']:raise ValueError('target condition source mismatch')
    target_definitions=target_source['objects']
if not public_intake and (args.owner_common_reference or args.discover_native_team_effects):
    if not args.source:raise ValueError('原生Self查询只接当前有限图')
    common=read(root/'fixtures/client-intake/cn-common-stack-2451868.json')
    if common['sourceSnapshotId']!=current['id']:raise ValueError('common query source mismatch')
    owner_definitions=[o for o in common['objects'] if o['source']['type']=='ConfigTStackElementParams']
tables=catalog['tables']
if args.native_tables:
    if not discover or not args.source:
        parser.error('--native-tables 只用于带当前控制图的批量发现')
    folder=args.native_tables/'Assets/ResourcesAssets/Config/NewTable'
    current_tables={}
    for name in ('skill','skill_level','skillsub_ele_value','skillsub_logic'):
        path=folder/(name+'.json')
        if name=='skillsub_logic' and not path.is_file():continue
        table=read(path)
        provenance=table.get('source',{})
        if (provenance.get('build')!=source['dataBuild'] or provenance.get('table')!=name or
            provenance.get('directory')!='native-table-data' or provenance.get('language') is not None or
            table.get('rowCount')!=len(table['rows'])):
            raise ValueError(f'技能表未绑定当前控制图版本: {name}')
        current_tables[name]=table['rows']
    tables={**tables,**current_tables}
if args.source_exit_reference and not args.source:raise ValueError('来源下场执行只接已重读的当前完整图')
logic_rows=(tables.get('skillsub_logic',[]) if public_intake else
    read(base/'tables/Assets/ResourcesAssets/Config/NewTable/skillsub_logic.json')['rows']) if args.source_exit_reference or public_intake else []

def source_exit_passive(rows,skill_id):
    logic=[row for row in rows if row['skillId']==skill_id]
    return (len(logic)==1 and logic[0]['skillLogicType']==6 and logic[0]['skillTag']=='202' and
        logic[0]['skillValidityCondition']=='3' and logic[0]['cleanupElementsOnSkillEnd']=='')

def target_condition_ref(element_id):
    matches=[o for o in target_definitions if o['data']['fields']['elementConfigId']==element_id and
        o['source']['type']=='ConfigTBuffElementParams']
    if len(matches)==1:return {'elementId':element_id,'source':matches[0]['source']}

def refs(value):
    if isinstance(value,dict):
        if 'assetPath' in value and value.get('null') is False:yield value
        for child in value.values():yield from refs(child)
    elif isinstance(value,list):
        for child in value:yield from refs(child)

def roots_for(control):
    reasons=[];injected=[];branches=[]
    obj=objects.get(key(control['source'])) if control and control['source'] else None
    if not obj or obj['source']['type']!='ConfigSkillControlConfig' or control['missing']:return [],['control-source-missing'],[]
    data=obj['data']['fields']['skillControlData']['fields']
    if data['playOnAwake'] or data['switchByMoveType'] or len(data['skillPlayers'])!=1:reasons.append('control-player-selection')
    for player in data['skillPlayers']:
        p=player['fields']
        if p['skillTrackDataPaths'] or any(p['TrackGroupHideData']['fields'].values()):reasons.append('control-track-selection')
        for ref in p['skillTrackDatas']:
            track=objects[key(ref)]
            tf=track['data']['fields']
            if track['source']['type']!='ConfigBehaviorlineTrackControlData' or tf['mute'] or tf['multiplayerDisabled']:reasons.append('root-track-dispatch')
            for line in tf.get('behaviorlineControl',[]):
                f=line['fields']
                if f['startFrame']!=0 or f['trackGroupIndex']!=0 or f['independentUse']:reasons.append('root-line-dispatch')
                for behavior_ref in f['behaviorList']:
                    behavior=objects[key(behavior_ref)];b=behavior['data']['fields']
                    if behavior['source']['type']!='ConfigInjectToOwnElementBehaviorData':reasons.append('root-behavior-type');continue
                    target=b['directInjectTargetType']['rawValue']
                    empty_card=(target==18 and b.get('injectCardIndex',{}).get('rawValue')==0 and
                        b.get('injectCardType',{}).get('rawValue') in (0,1))
                    if b['startFrame']!=0 or b['removeElementOnEnd'] or target!=0 and not empty_card or b['elementList'] or not b['elementDataList']:
                        reasons.append('root-injection-target-or-lifecycle')
                    branches.append({'source':behavior['source'],'directInjectTargetType':target,
                        'elementSources':b['elementDataList'],
                        **({'policy':'source-empty-kibo-card-mask-reference','injectCardIndex':0,
                            'injectCardType':b['injectCardType']['rawValue'],'selectedTargetCount':0} if empty_card else {})})
                    # Config getter reads the mask unchanged; all four native card
                    # loops test mask & (1 << index). Keep this branch as evidence,
                    # without registering its root on a substitute Self entity.
                    if not empty_card:injected.extend(b['elementDataList'])
    return injected,list(dict.fromkeys(reasons)),branches


def native_level_source(definitions, direct_level):
    if len(definitions)==1:
        return {'skillDefinition':definitions[0]}
    # LoadPassiveSkill uses a matching skill_level row first. BaseElement then
    # reads the directly owned skill's parameters without a TDSkill lookup.
    if not definitions and direct_level:
        return {'directSkillLevel':{field:direct_level[field] for field in ('id','skillId','level','subSkillId')}}
    return None


def native_initial_properties(elements, roots, profile, level_source, skill_id):
    initial=profile.get('initialEffects',[])
    if (not level_source or not initial or profile['rules'] or
        not source_exit_passive(tables.get('skillsub_logic',[]),skill_id) or
        len(roots)!=len(initial) or len(elements)!=len(roots) or
        {key(r) for r in roots}!={key(e['source']) for e in initial}):
        return None
    for node in elements:
        f=node['data']['fields']
        if (node['source']['type']!='ConfigTChangePropertyElementParams' or f['time']!=-1 or
            f['calculateType']['rawValue'] not in ((1,2) if public_intake else (1,)) or
            any(f[k]['rawValue']!=v for k,v in (('combineType',3),('inheritType',0),('executeTargetType',0),
                ('changeType',0),('checkType',0),('specialPropertyType',0),('frequencyType',0),
                ('playerProperty',0),('kiBoApplyType',1))) or
            f['clearType']['rawValue'] not in (0,74) or f['snapshot'] or f['isLasting'] or
            any(f[k] for k in ('mutuallyExclusiveId','stateType','maxCount','cancelWithTags',
                'defaultConditions','changePeopertyConditionArrayDatas'))):
            return None
        formula=f['formulaParams']['fields']
        value_formula=3 if public_intake and f['calculateType']['rawValue']==2 else 5
        if (formula['function_1'],formula['function_2'],formula['formulaParamValues'][6])!=(1,value_formula,10000):
            return None
    return {'policy':'source-preloaded-owner-property-reference',**level_source,
        'rootSources':[next(o['source'] for o in elements if key(o['source'])==key(ref)) for ref in roots],
        'elementSources':[o['source'] for o in elements]}


def timed_enemy_break_program(elements, roots, profile, level_source):
    # The shared expression compiler has already validated the exact timer,
    # temporary registration and target property closure.
    rules=profile['rules']
    if not level_source or not profile['supported'] or len(roots)!=1 or len(rules)!=2 or len(elements)!=3:
        return None
    timer,listener=rules
    if (timer['triggerKind']!='timer-attempt' or key(timer['source'])!=key(roots[0]) or
        not listener.get('temporaryListener') or len(timer['effects'])!=1 or
        timer['effects'][0].get('kind')!='enemy-break-listener'):
        return None
    return {'policy':'source-owner-time-loop-target-break-reference','rootSources':[timer['source']],
        'listenerSource':listener['source'],'elementSources':[o['source'] for o in elements],**level_source}


def native_self_count_condition(condition, nodes):
    """A real Self element count, not an arbitrary entity/formula binding."""
    formula=condition.get('nativeFormula')
    operands=[o for o in formula['formula'] if o['elementType']==1] if formula and formula['id']==condition['conditionParam2'] else []
    if len(operands)!=1:return False
    operand=operands[0];index=-operand['customInt'];parameters=condition['formulaParameters']
    if (operand['targetType'],operand['typeInt'],operand['prefix'],operand['isFilter'])!=(1,-1,1,0) or not 0<index<len(parameters):
        return False
    element_id=parameters[index]
    local=condition.get('layerQueries',{}).get(str(index))
    shared=condition.get('nativeOwnerQueries',{}).get(str(index))
    if local and not shared:
        node=nodes.get(key(local))
        return (node and node['source']['type']=='ConfigTChangePropertyElementParams' and
                node['data']['fields']['elementConfigId']==element_id)
    return (not local and shared and shared['policy']=='source-native-self-common-layer-reference' and
            shared['elementId']==element_id and shared['source']['type']=='ConfigTStackElementParams')


def native_skill_properties(elements, roots, profile, level_source, other_programs=()):
    """Bind a closed, ordinary Skill -> Self/AllHero property graph.

    The rule expression compiler already binds the selected rank rows. Keep
    the raw graph here: runtime uses the same listeners and properties as Hero
    skills, with the owner level applied when each property is injected.
    """
    nodes={key(o['source']):o for o in elements}
    other_roots={key(ref) for program in other_programs for ref in program['rootSources']}
    other_nodes={key(ref) for program in other_programs for ref in program['elementSources']}
    root_keys=[key(r) for r in roots if key(r) not in other_roots]
    rules={key(r['source']):r for r in profile['rules'] if key(r['source']) not in other_roots}
    if (not level_source or not profile['supported'] or not root_keys or
        len(root_keys)!=len(rules) or set(root_keys)!=rules.keys() or profile.get('initialEffects')):
        return None,'not-closed-skill-trigger-graph'
    visited=set(root_keys);needs_battle_lifetime=False
    for root_key in root_keys:
        r=rules[root_key];f=nodes[root_key]['data']['fields'];p=f['formulaParams']['fields']
        finite=r['eventType']==5 and r['counterLimit']>0 and any(program.get('propertyLayerSources') for program in other_programs)
        def condition_supported(c):
            if c['conditionParam1']==10000:
                return (args.discover_native_team_effects and r['conditionMode']==0 and r['counterLimit']==-1 and
                        native_self_count_condition(c,nodes))
            return (c['conditionParam1'] in ((6,11) if r['eventType']==6 else (11,)) and
                    c['conditionParam2']>=(0 if c['conditionParam1']==6 else 1))
        if (r['eventType'] not in (5,6) or r['registrationTargetType']!=0 or (r['counterLimit']!=-1 and not finite) or
            not r['conditions'] or not all(condition_supported(c) for c in r['conditions']) or
            f['combineType']['rawValue']!=3 or f['duration']!=-1 or f['triggerIntervalTimes'] not in (0,1) or
            any(f[k]['rawValue'] for k in ('clearType','inheritType','executeTargetType')) or
            any(f[k] for k in ('triggerTargetParam1','triggerTargetParam2','exitBattleClear','snapshot','stateType',
                'mutuallyExclusiveId','cancelWithTags','zeroTriggerConditionList','finishTriggerConditionList')) or
            p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or
            len(r['effects'])!=len(f['triggerEffectList'])):
            return None,'skill-event-condition-or-lifecycle'
        for raw,effect in zip(f['triggerEffectList'],r['effects']):
            e=raw['fields'];ref=key(e['targetElementUID']);child=nodes.get(ref)
            if (not child or child['source']['type']!='ConfigTChangePropertyElementParams' or
                ref!=key(effect['source']) or effect['targetType'] not in ((0,) if finite else (0,15)) or effect.get('kind') or
                any(e[k] for k in ('considerInterrupt','bParam1','bParam2','bParam3','param1','param2','param3','param4','param5','fParam1'))):
                return None,'skill-payload-not-ordinary-property'
            c=child['data']['fields'];clear=c['clearType']['rawValue']
            battle_lifetime=(clear==66 and args.discover_native_team_effects and not finite and
                c['combineType']['rawValue']==3 and not any(tag in (1000,1001,1002,1003,1004) for tag in c['types']))
            property_rows=[c]+[x['fields']['changeProperty']['fields'] for x in c['changePeopertyConditionArrayDatas']]
            # Current OnValidatorEvent compares the actual combat event type
            # first. None (0) receives no CauseDmg/Attack/ReceiveDmg/SkillUse
            # callback, including when the data has a positive limit.
            if any(row['frequency']>0 and row['frequencyType']['rawValue']!=0 for row in property_rows):
                return None,'property-combat-event-count-lifetime'
            if (c['time']<=0 or (clear!=0 and not battle_lifetime) or
                any(c[k]['rawValue'] for k in ('checkType','inheritType','executeTargetType')) or
                any(c[k] for k in ('snapshot','isLasting','stateType','mutuallyExclusiveId','cancelWithTags','defaultConditions')) or
                any(x['fields']['conditionOperate']['rawValue'] or x['fields']['changeProperty']['fields']['checkType']['rawValue']
                    for x in c['changePeopertyConditionArrayDatas'])):
                return None,'property-target-or-lifetime'
            needs_battle_lifetime|=battle_lifetime
            visited.add(ref)
    if (visited|other_nodes)!=nodes.keys():
        return None,'unhandled-skill-graph-node'
    return {'policy':'source-skill-property-graph-reference','rootSources':[nodes[k]['source'] for k in root_keys],
        'elementSources':[o['source'] for o in elements if key(o['source']) in visited],
        **({'requiresBattleLifecycle':True} if needs_battle_lifetime else {}),**level_source},None


def permanent_owner_event(root, rule, event_type, condition_modes=(0,), clear_types=(0,), registration_targets=(0,), allow_snapshot=False):
    f=root['data']['fields'];p=f['formulaParams']['fields']
    return (root['source']['type']=='ConfigTTriggerElementParams' and rule['eventType']==event_type and
        f['triggerTargetType']['rawValue']==rule['registrationTargetType'] and
        rule['registrationTargetType'] in registration_targets and rule['counterLimit']==-1 and rule['conditionMode'] in condition_modes and
        f['duration']==-1 and f['combineType']['rawValue']==3 and f['triggerIntervalTimes'] in (0,1) and
        f['clearType']['rawValue'] in clear_types and not any(f[k]['rawValue'] for k in ('inheritType','executeTargetType')) and
        (allow_snapshot or not f['snapshot']) and
        not any(f[k] for k in ('triggerTargetParam1','triggerTargetParam2','exitBattleClear','stateType',
            'mutuallyExclusiveId','cancelWithTags','zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList')) and
        p['function_1']==1 and p['formulaParamValues'][6]==10000 and len(rule['effects'])==len(f['triggerEffectList']))


def native_after_heal_effects(elements, roots, profile, definitions):
    """Source-owned AfterHeal -> actual healed target / party properties or Self SP."""
    if len(definitions)!=1 or not profile['supported'] or not roots or profile.get('initialEffects'):
        return None
    nodes={key(o['source']):o for o in elements}
    root_keys=[key(r) for r in roots]
    rules={key(r['source']):r for r in profile['rules']}
    if len(root_keys)!=len(rules) or set(root_keys)!=rules.keys():
        return None
    visited=set(root_keys)
    for root_key in root_keys:
        r=rules[root_key];root=nodes[root_key];f=root['data']['fields']
        if not permanent_owner_event(root,r,44) or any(c['conditionParam1']!=11 or c['conditionParam2']<0 for c in r['conditions']):
            return None
        # Current TriggerElementConfig does not consume sustainElement. With a
        # permanent preload, no clear/reset branches and no competing root,
        # deleteChildElement cannot dispose its child on the active axis.
        for raw,effect in zip(f['triggerEffectList'],r['effects']):
            e=raw['fields'];ref=key(e['targetElementUID']);child=nodes.get(ref)
            if (not child or ref!=key(effect['source']) or
                any(e[k] for k in ('considerInterrupt','bParam1','bParam2','bParam3','param1','param2','param3','param4','param5','fParam1'))):
                return None
            c=child['data']['fields'];params=c['formulaParams']['fields']
            if params['function_1']!=1 or params['formulaParamValues'][6]!=10000 or params['function_2'] not in (3,5):
                return None
            if child['source']['type']=='ConfigTSpElementParams':
                enhanced=public_intake and c['enhanceable'] and effect.get('kind')=='native-sp'
                if ((not enhanced and (effect.get('kind')!='direct-sp' or c['enhanceable'])) or effect['targetType']!=0 or
                    any(c[k]['rawValue'] for k in ('recoverType','shareType','petShareType','mainPetShareType','executeTargetType'))):
                    return None
            elif child['source']['type']=='ConfigTChangePropertyElementParams':
                if (effect.get('kind') or effect['targetType'] not in (1,15) or c['time']<=0 or
                    c['frequency']>0 and c['frequencyType']['rawValue']!=0 or
                    any(c[k]['rawValue'] for k in ('checkType','clearType','inheritType','executeTargetType')) or
                    any(c[k] for k in ('snapshot','isLasting','stateType','mutuallyExclusiveId','cancelWithTags',
                        'defaultConditions','changePeopertyConditionArrayDatas'))):
                    return None
            else:
                return None
            visited.add(ref)
    if visited!=nodes.keys():
        return None
    return {'policy':'source-after-heal-effect-graph-reference','rootSources':[nodes[k]['source'] for k in root_keys],
        'elementSources':[o['source'] for o in elements],'skillDefinition':definitions[0]}


def native_switch_properties(elements, roots, profile, definitions):
    # A mixed set can own a separate damage listener. Only claim the complete
    # SwitchEnter roots and their leaves here; keep the other rules in place.
    if len(definitions)!=1 or not profile['supported'] or profile.get('initialEffects'):
        return None
    nodes={key(o['source']):o for o in elements}
    roots_by_key={key(r):r for r in roots}
    rules={key(r['source']):r for r in profile['rules'] if r['eventType']==34}
    if not rules or any(k not in roots_by_key for k in rules):
        return None
    visited=set(rules)
    for root_key,r in rules.items():
        root=nodes[root_key];f=root['data']['fields']
        if not permanent_owner_event(root,r,34) or r['conditions']:
            return None
        for raw,effect in zip(f['triggerEffectList'],r['effects']):
            e=raw['fields'];ref=key(e['targetElementUID']);child=nodes.get(ref)
            if (not child or child['source']['type']!='ConfigTChangePropertyElementParams' or
                ref!=key(effect['source']) or effect.get('kind') or effect['targetType'] not in (0,15) or
                any(e[k] for k in ('considerInterrupt','bParam1','bParam2','bParam3','param1','param2','param3','param4','param5','fParam1'))):
                return None
            c=child['data']['fields'];p=c['formulaParams']['fields'];clear=c['clearType']['rawValue']
            if (c['time']<=0 or c['combineType']['rawValue']!=3 or clear not in (0,66) or
                clear and effect['targetType']!=0 or c['frequency']>0 and c['frequencyType']['rawValue']!=0 or
                any(c[k]['rawValue'] for k in ('checkType','inheritType','executeTargetType')) or
                any(c[k] for k in ('snapshot','isLasting','stateType','mutuallyExclusiveId','cancelWithTags',
                    'defaultConditions','changePeopertyConditionArrayDatas')) or
                p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or p['function_2'] not in (3,5)):
                return None
            visited.add(ref)
    return {'policy':'source-switch-enter-property-graph-reference','rootSources':[nodes[k]['source'] for k in roots_by_key if k in rules],
        'elementSources':[o['source'] for o in elements if key(o['source']) in visited],'skillDefinition':definitions[0]}


def native_owner_event_properties(elements, roots, profile, level_source, event_types):
    """Bind closed, permanent listeners with ordinary native property leaves."""
    if not level_source or not profile['supported'] or not roots or profile.get('initialEffects'):
        return None
    nodes={key(o['source']):o for o in elements}
    damage=event_types==(1,2)
    owned_root=profile.get('nativeOwnedBuff',{}).get('rootSource')
    rules={key(r['source']):r for r in profile['rules'] if r['eventType'] in event_types and
           not (damage and owned_root and key(r['source'])==key(owned_root))}
    root_keys=[key(r) for r in roots if not damage or key(r) in rules]
    if not root_keys or len(root_keys)!=len(rules) or set(root_keys)!=rules.keys():
        return None
    visited=set(root_keys)
    target_sources={}
    for root_key in root_keys:
        r=rules[root_key];root=nodes[root_key];f=root['data']['fields']
        conditions=r['conditions'];event_type=r['eventType']
        target_ids={c['conditionParam2'] for c in conditions if c['conditionParam1']==12}
        target_refs={i:target_condition_ref(i) for i in sorted(target_ids)}
        # Weak-break 40 already has its own verified target ledger. Shared
        # consumption windows need a definition even when not on this axis.
        if damage and any(not ref and i!=40 for i,ref in target_refs.items()):
            return None
        fixed_target_window=(event_type==2 and bool(target_refs) and all(target_refs.values()) and
            all(c['conditionParam1'] in (11,12) for c in conditions))
        if damage:target_sources.update((i,ref) for i,ref in target_refs.items() if ref)
        # These roots are injected on the wearer by the wearer's owned skill.
        # Source and Self both resolve to that Hero; leaves still choose their
        # own recipients using the real event.
        if not permanent_owner_event(root,r,event_type,(0,1) if damage else (0,),(0,2) if damage else (0,),
            registration_targets=(0,2) if damage else (0,),allow_snapshot=fixed_target_window) or not r['effects']:
            return None
        if f['snapshot'] and any(item['elementType']==1 for item in programs[1]['formula']):
            return None
        if event_type==10:
            if (f['deleteChildElement'] or not any(c['conditionParam1'] in (8,13) for c in conditions) or
                any(not (c['conditionParam1'] in (8,13) and c['conditionParam2']>0 or
                         c['conditionParam1']==14 and c['conditionParam2']==0) for c in conditions)):
                return None
        elif event_type==25:
            if any(c['conditionParam1']!=11 or c['conditionParam2']<=0 for c in conditions):
                return None
        elif damage:
            owner_layer_condition=(event_type==1 and r['conditionMode']==0 and r['registrationTargetType']==0 and
                all(c['conditionParam1'] in (11,10000) for c in conditions))
            for c in conditions:
                t=c['conditionParam1']
                if (c['conditionParam2']<(0 if t in (6,11) else 1) or
                    c['conditionParam3'] and not (public_intake and t==8) or c['conditionParam4'] or c['conditionParamList']):
                    return None
                if t not in (6,8,11,12,13) and not (t==10000 and owner_layer_condition and native_self_count_condition(c,nodes)):
                    return None
        else:
            return None
        for raw,effect in zip(f['triggerEffectList'],r['effects']):
            e=raw['fields'];ref=key(e['targetElementUID']);child=nodes.get(ref)
            target_property=event_type==2 and effect['targetType']==1
            if (not child or child['source']['type']!='ConfigTChangePropertyElementParams' or
                ref!=key(effect['source']) or effect.get('kind') or
                (not target_property and effect['targetType'] not in ((0,) if event_type==25 else (0,15))) or
                any(e[k] for k in ('considerInterrupt','bParam1','bParam2','bParam3','param1','param2','param3','param4','param5','fParam1'))):
                return None
            c=child['data']['fields'];p=c['formulaParams']['fields'];combine=c['combineType']['rawValue']
            source_exit=fixed_target_window and effect['targetType']==0 and c['clearType']['rawValue']==74 and (
                profile.get('sourceLifetimeReference',{}).get('policy')=='source-owner-clear-flags-reference')
            if (c['time']<=0 or combine not in (3,4) or combine==4 and c['combineNumber']<1 or
                c['frequency']>0 and c['frequencyType']['rawValue']!=0 or
                c['clearType']['rawValue'] not in ((0,) if event_type==10 else (0,66)) and not source_exit or
                c['clearType']['rawValue']==66 and effect['targetType']!=0 and not target_property or
                target_property and (c['attributeID']['rawValue']!=202 or c['calculateType']['rawValue']!=1 or c['defaultPropertyTags']) or
                any(c[k]['rawValue'] for k in ('checkType','inheritType','executeTargetType')) or
                any(c[k] for k in ('snapshot','isLasting','stateType','mutuallyExclusiveId','cancelWithTags',
                    'defaultConditions','changePeopertyConditionArrayDatas')) or
                p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or p['function_2'] not in (3,5) or
                event_type!=10 and 41 in c['types'] or f['deleteChildElement'] and c['isLasting'] or
                f['snapshot'] and any(i['elementType']==1 for fid in (p['function_1'],p['function_2']) for i in programs[fid]['formula'])):
                return None
            visited.add(ref)
    if not damage and visited!=nodes.keys():
        return None
    return {'policy':'source-owner-damage-property-graph-reference' if damage else
        'source-after-element-get-property-reference' if event_types==(10,) else 'source-before-critical-property-reference',
        'rootSources':[nodes[k]['source'] for k in root_keys],
        'elementSources':[o['source'] for o in elements if key(o['source']) in visited],**level_source,
        **({'requiresTargetState':True} if target_sources or any(e['targetType']==1 for r in rules.values() for e in r['effects']) else {}),
        **({'targetElementSources':list(target_sources.values())} if target_sources else {}),
        **({'rootClearFlags':sorted({nodes[k]['data']['fields']['clearType']['rawValue'] for k in root_keys})} if damage else {})}


def native_fixed_boss_effects(elements, roots, skill_id, definitions):
    """Project only provably unreachable routes. Keep each original source."""
    if not roots or len(definitions)!=1:return None
    nodes={key(o['source']):o for o in elements}
    active_roots=[];skill_roots=[];excluded=[];active_objects={}
    def route(ref):
        o=nodes.get(key(ref))
        if not o or o['source']['type']!='ConfigTTriggerElementParams':return None
        f=o['data']['fields'];targets=[e['fields']['targetType']['rawValue'] for e in f['triggerEffectList']]
        if (not targets or f['executeTargetType']['rawValue']!=0 or f['inheritType']['rawValue']!=0 or
            any(f[k] for k in ('zeroEffectList','finishEffectList','zeroTriggerConditionList','finishTriggerConditionList'))):return None
        t=f['triggerType']['rawValue'];event=f['triggerParam1'];target=f['triggerTargetType']['rawValue'];reason=None
        if t==1 and target in (9,13):
            reason='pet-listener-without-receiver'
        elif target==0 and all(code in (9,13) for code in targets):
            reason='pet-effects-without-receiver'
        elif t==1 and target==0 and event==4:
            reason='enemy-does-not-attack'
        elif t==1 and target==0 and event==10 and f['triggerConditionType']['rawValue']==0 and any(
            c['fields']['conditionParam1']==13 and c['fields']['conditionParam2']==62 and
            c['fields']['conditionParam3']==c['fields']['conditionParam4']==0 and not c['fields']['conditionParamList']
            for c in f['triggerConditionList']):
            reason='parry-success-excluded'
        if reason:
            excluded.append({'source':o['source'],'reason':reason})
            return False
        # Only prune a trailing sequence of targetless injections, preserving
        # every executed payload's original effect ordinal.
        kept=[i for i,code in enumerate(targets) if code not in (9,13)]
        if not (t==1 and target==0 and event in (5,6) and kept and
                kept==list(range(len(kept))) and len(kept)<len(targets)):return None
        copy_o=copy.deepcopy(o)
        copy_o['data']['fields']['triggerEffectList']=f['triggerEffectList'][:len(kept)]
        excluded.append({'source':o['source'],'reason':'pet-effect-suffix-without-receiver','keptEffectCount':len(kept)})
        active_objects[key(ref)]=copy_o
        skill_roots.append(o['source'])
        for e in copy_o['data']['fields']['triggerEffectList']:
            child_ref=e['fields']['targetElementUID']
            child=nodes.get(key(child_ref))
            if not child:return None
            active_objects[key(child_ref)]=child
        return True
    for ref in roots:
        o=nodes.get(key(ref))
        if not o:return None
        if o['source']['type']=='ConfigTBuffElementParams':
            f=o['data']['fields'];p=f['formulaParams']['fields']
            if (f['time']!=-1 or f['combineType']['rawValue']!=3 or f['clearType']['rawValue']!=0 or
                f['inheritType']['rawValue']!=0 or f['executeTargetType']['rawValue']!=0 or f['frequency']!=0 or
                p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or
                any(f[k] for k in ('pauseWhenExecutorLeave','cancelWithTags','conditionElements','injectElementList',
                    'notDelElementDataList','notDelElementList','elementEffectsList','snapshot','stateType','mutuallyExclusiveId')) or
                not f['injectElementDataList']):return None
            child_states=[route(child) for child in f['injectElementDataList']]
            if None in child_states or not any(child_states):return None
            active_roots.append(o['source'])
        else:
            state=route(ref)
            if state is None:return None
            if state:active_roots.append(o['source'])
    if not excluded:return None
    if skill_roots:
        graph=list(active_objects.values())
        compiled=compiler.compile_effects({'build':mechanics_build,'sets':[{'setId':None,'skillId':skill_id,'objects':graph}],
            'formulaPrograms':programs})['sets'][0]
        if not native_skill_properties(graph,skill_roots,compiled,native_level_source(definitions,None))[0]:return None
    return {'policy':'source-fixed-boss-effect-graph-reference','rootSources':active_roots,
        'elementSources':[o['source'] for o in elements],'skillDefinition':definitions[0],'excluded':excluded}


def accumulated_property_roots(elements,roots,skill_id):
    """Bind the observed native consume -> property shapes, not a new counter."""
    by_key={key(o['source']):o for o in elements}
    listeners=[by_key[key(ref)] for ref in roots if by_key.get(key(ref),{}).get('source',{}).get('type')=='ConfigTAccumulatedConsumeElementParams']
    if not listeners:return None
    if not args.source or not (args.accumulated_consume_reference or args.discover_native_team_effects):return None
    required={};needs_battle_lifetime=False
    for listener in listeners:
        f=listener['data']['fields'];p=f['formulaParams']['fields']
        if (any(f[name]['rawValue']!=value for name,value in (
                ('elementType',35),('countType',0),('combineType',3),('clearType',0),('inheritType',0),
                ('executeTargetType',0),('countConditionType',0),('effectConditionType',0))) or
            f['mutuallyExclusiveId']!=0 or f['time']!=-1 or not isinstance(f['recordByElementType'],bool) or
            any(f[name] for name in ('clearTypes','cancelWithTags','countConditionList','effectConditionList')) or
            len(f['effectList'])!=1 or p['function_1']!=1 or p['formulaParamValues'][6]!=10000):
            return None
        effect=f['effectList'][0]['fields'];ref=effect['targetElementUID'];child=by_key.get(key(ref)) if not ref.get('null') else None
        if (effect['effectType']['rawValue']!=0 or
            effect['considerInterrupt'] or any(effect[k] for k in ('param1','param2','param3','param4','param5','fParam1','bParam1','bParam2','bParam3')) or
            not child or child['source']['type']!='ConfigTChangePropertyElementParams'):
            return None
        c=child['data']['fields'];cp=c['formulaParams']['fields']
        shape=(f['consumeCount'],f['recordByElementType'],f['recorderDamageElementalType']['rawValue'],effect['targetType']['rawValue'],
               c['attributeID']['rawValue'],c['calculateType']['rawValue'],c['frequency'],cp['function_2'])
        duration_and_tags=(c['time'],c['defaultPropertyTags'])
        # The public crit payload keeps its authored damage tag and duration;
        # the shared property runtime already applies both when reading HP.
        valid_tagged_crit=(public_intake and shape==(1,True,2,0,7,1,9999,5) and c['time']>0 and c['defaultPropertyTags']==[300])
        battle_payload=(public_intake and shape==(1,True,-1,0,21,1,0,5) and c['time']>0 and
            c['combineNumber']>0 and c['defaultPropertyTags']==[307,308] and c['exitBattleClear'] is True)
        if not (valid_tagged_crit or battle_payload) and (shape,duration_and_tags) not in (
                ((1,True,2,0,7,1,9999,5),(15000,[])),((2,True,-1,0,229,2,0,3),(15000,[])),((1,False,2,15,1,2,9999,3),(24000,[]))):
            return None
        if (any(c[name]['rawValue']!=value for name,value in (
                ('changeType',0),('checkType',0),('specialPropertyType',0),
                ('combineType',4 if battle_payload else 3),('clearType',66 if battle_payload else 0),
                ('inheritType',0),('executeTargetType',0),('frequencyType',0))) or
            c['mutuallyExclusiveId']!=0 or c['snapshot'] or
            any(c[name] for name in ('cancelWithTags','defaultConditions','changePeopertyConditionArrayDatas')) or
            cp['function_1']!=1 or cp['formulaParamValues'][6]!=10000):
            return None
        required[key(listener['source'])]=listener['source'];required[key(child['source'])]=child['source']
        needs_battle_lifetime|=battle_payload
    definitions=[r for r in tables['skill'] if r['id']==skill_id]
    if len(definitions)!=1:return None
    return {'policy':'source-controlled-hero-shared-consume-reference','rootSources':[o['source'] for o in listeners],
            'elementSources':list(required.values()),'skillDefinition':definitions[0],
            **({'requiresBattleLifecycle':True} if needs_battle_lifetime else {})}

def timed_effect_root(elements,roots,skill_id,*,local_property_counts=False):
    """Bind one native Self loop to finite properties or damage listeners."""
    if not args.source or len(roots)!=1:return None
    nodes={key(o['source']):o for o in elements}
    root=nodes.get(key(roots[0]))
    if not root or root['source']['type']!='ConfigTTriggerElementParams':return None
    f=root['data']['fields'];p=f['formulaParams']['fields']
    if (f['triggerType']['rawValue']!=0 or f['triggerParam1']!=1 or f['triggerParam2']<0 or
        f['triggerCounter'] not in (-1,0) or f['triggerFrequency']!=0 or f['triggerIntervalTimes']!=1 or f['duration']!=-1 or
        f['triggerInv'] or f['sustainElement'] or not f['triggerEffectList'] or f['triggerConditionType']['rawValue'] not in (0,1,2,3) or
        any(f[field]['rawValue']!=value for field,value in (('combineType',3),('inheritType',0),('executeTargetType',0),('triggerTargetType',0))) or
        f['triggerTargetParam1'] or f['triggerTargetParam2'] or f['stateType'] or f['mutuallyExclusiveId'] or f['snapshot'] or
        any(f[field] for field in ('zeroEffectList','finishEffectList','zeroTriggerConditionList','finishTriggerConditionList','cancelWithTags')) or
        p['function_1']!=1 or p['formulaParamValues'][6]!=10000):
        return None
    common={};layer_sources={}
    for condition in f['triggerConditionList']:
        c=condition['fields'];program=programs.get(c['conditionParam2'])
        if c['conditionParam1']!=10000 or c['conditionParam3'] or c['conditionParam4'] or c['conditionParamList'] or not program:return None
        for operand in program['formula']:
            if operand['elementType']!=1:continue
            index=-operand['customInt'];params=p['formulaParamValues']
            if (operand['targetType'],operand['typeInt'],operand['prefix'],operand['isFilter'])!=(1,-1,1,0):return None
            element_id=operand['customInt'] if operand['customInt']>0 else params[index] if 0<index<len(params) else None
            matches=[o['source'] for o in owner_definitions if o['data']['fields']['elementConfigId']==element_id]
            if len(matches)==1:
                common[key(matches[0])]=matches[0]
                continue
            if not local_property_counts or matches or operand['customInt']>=0:return None
            local=[o['source'] for o in elements if o['source']['type']=='ConfigTChangePropertyElementParams' and
                o['data']['fields']['elementConfigId']==element_id and o['data']['fields']['combineType']['rawValue']==4]
            if len(local)!=1:return None
            layer_sources[key(local[0])]=local[0]
    listeners={};properties={}
    for effect in f['triggerEffectList']:
        e=effect['fields'];ref=e['targetElementUID']
        child=nodes.get(key(ref)) if not ref.get('null') else None
        if (not child or e['effectType']['rawValue'] or
            any(e[k] for k in ('param1','param2','param3','param4','param5','fParam1','bParam1','bParam2','bParam3','considerInterrupt'))):return None
        c=child['data']['fields'];t=child['source']['type']
        if t=='ConfigTTriggerElementParams' and e['targetType']['rawValue']==0 and c['triggerType']['rawValue']==1 and c['triggerParam1']==2 and c['duration']>0:
            listeners[key(ref)]=child['source']
        elif (t=='ConfigTChangePropertyElementParams' and e['targetType']['rawValue'] in (0,15) and c['time']>0 and
            c['combineType']['rawValue'] in ((3,4,5) if local_property_counts else (3,4)) and
            c['clearType']['rawValue']==c['inheritType']['rawValue']==c['executeTargetType']['rawValue']==0 and
            c['frequency']==c['stateType']==c['mutuallyExclusiveId']==0 and
            not any(c[k] for k in ('cancelWithTags','snapshot','defaultConditions','changePeopertyConditionArrayDatas'))):
            properties[key(ref)]=child['source']
        else:return None
    definitions=[r for r in tables['skill'] if r['id']==skill_id]
    clear=f['clearType']['rawValue']
    if len(definitions)!=1 or bool(listeners)==bool(properties) or (listeners and
        (not common or not f['deleteChildElement'] or f['triggerCounter']!=-1 or clear!=0)) or (properties and clear not in (0,66)):return None
    if local_property_counts:
        if not layer_sources or common or listeners or clear!=0 or not f['deleteChildElement'] or any(
            e['fields']['targetType']['rawValue']!=0 for e in f['triggerEffectList']):return None
        keys={key(root['source'])}|properties.keys()|layer_sources.keys()
        return {'policy':'source-timed-owner-property-reference','rootSource':root['source'],'rootSources':[root['source']],
            'propertySources':list(properties.values()),'propertyLayerSources':list(layer_sources.values()),'commonSources':[],
            'elementSources':[o['source'] for o in elements if key(o['source']) in keys],'skillDefinition':definitions[0]}
    return {'policy':'source-timed-owner-property-reference' if properties else 'source-timed-owner-damage-window-reference',
            'rootSource':root['source'],**({'propertySources':list(properties.values())} if properties else {'listenerSources':list(listeners.values())}),
            'commonSources':list(common.values()),
            'elementSources':[o['source'] for o in elements]+list(common.values()),'skillDefinition':definitions[0]}

def acquisition_root(elements,roots,rules,skill_id):
    """Bind the native holder event and actual self/Buff registration graph."""
    if not args.source or len(roots)!=1 or not rules:return None
    nodes={key(o['source']):o for o in elements}
    root=nodes.get(key(roots[0]));events={r['eventType'] for r in rules}
    if not root or events not in ({9},{40}):return None
    event_type=next(iter(events));marks=event_type==9
    if root['source']['type']==('ConfigTBuffElementParams' if marks else 'ConfigTTriggerElementParams'):
        f=root['data']['fields'];p=f['formulaParams']['fields']
        if marks:
            if (f['time']!=-1 or f['frequency'] or f['pauseWhenExecutorLeave'] or f['snapshot'] or
                f['stateType'] or f['mutuallyExclusiveId'] or p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or
                f['combineType']['rawValue']!=3 or any(f[k]['rawValue'] for k in ('clearType','inheritType','executeTargetType')) or
                any(f[k] for k in ('conditionElements','cancelWithTags','notDelElementDataList','elementEffectsList','types'))):return None
            listeners=f['injectElementDataList']
        else:listeners=roots
    else:return None
    expected={key(ref) for ref in listeners};common={};payload=set()
    if len(expected)!=len(listeners) or expected!={key(r['source']) for r in rules}:return None
    for r in rules:
        f=nodes[key(r['source'])]['data']['fields'];p=f['formulaParams']['fields']
        conditions={c['conditionParam1']:c['conditionParam2'] for c in r['conditions']}
        if (len(conditions)!=len(r['conditions']) or set(conditions)!=({13,14} if marks else {14}) or
            conditions[14]!=(0 if marks else 2) or r['triggerKind']!='event' or r['conditionMode']!=0 or
            r['registrationTargetType']!=0 or r['counterLimit']!=-1 or r['cooldownMs']!=0 or r['clearOnExitBattle'] or
            f['sustainElement'] or f['triggerIntervalTimes']!=1 or f['combineType']['rawValue']!=3 or
            f['stateType'] or f['mutuallyExclusiveId'] or f['snapshot'] or
            any(f[k]['rawValue'] for k in ('inheritType','executeTargetType','clearType')) or
            any(f[k] for k in ('triggerTargetParam1','triggerTargetParam2','zeroTriggerConditionList','finishTriggerConditionList','cancelWithTags')) or
            p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or not r['effects']):return None
        if marks:
            element_id=conditions[13]
            refs=[o['source'] for o in owner_definitions if o['data']['fields']['elementConfigId']==element_id]
            if len(refs)!=1 or element_id in common:return None
            common[element_id]=refs[0]
        for e in r['effects']:
            if e.get('kind') or e['targetType'] not in (0,15) or e['stackMode']!='replace' or e['clearType']!=0:return None
            c=nodes[key(e['source'])]['data']['fields']
            if (c['frequency'] or c['mutuallyExclusiveId'] or c['snapshot'] or c['defaultConditions'] or c['cancelWithTags'] or
                c['inheritType']['rawValue'] or c['executeTargetType']['rawValue'] or c['changePeopertyConditionArrayDatas']):return None
            payload.add(key(e['source']))
    definitions=[r for r in tables['skill'] if r['id']==skill_id]
    if len(definitions)!=1 or set(nodes)!={key(roots[0])}|expected|payload:return None
    return {'policy':'source-owner-acquisition-property-reference','eventType':event_type,'rootSource':root['source'],
        'listenerSources':[nodes[k]['source'] for k in nodes if k in expected],
        'commonSources':list(common.values()),'elementSources':[o['source'] for o in elements]+list(common.values()),
        'skillDefinition':definitions[0]}

def marker_effect_program(elements,roots,skill_id,bind_clear):
    """Bind linked owner markers and native effects; do not precompute counts."""
    if not args.source or len(roots)<2:return None
    nodes={key(o['source']):o for o in elements}
    marker_nodes={k:o for k,o in nodes.items() if o['source']['type']=='ConfigTBuffElementParams'}
    if not marker_nodes:return None
    owned_markers=set();owned_children=set()
    for marker_key,o in marker_nodes.items():
        f=o['data']['fields'];p=f['formulaParams']['fields'];combine=f['combineType']['rawValue']
        if (combine not in (3,4) or combine==4 and f['combineNumber']<=0 or f['time']!=-1 or f['frequency'] or
            f['stateType'] or f['mutuallyExclusiveId'] or f['snapshot'] or f['pauseWhenExecutorLeave'] or
            any(f[k]['rawValue'] for k in ('clearType','inheritType','executeTargetType')) or
            any(f[k] for k in ('notDelElementDataList','conditionElements','elementEffectsList','types','cancelWithTags')) or
            p['function_1']!=1 or p['formulaParamValues'][6]!=10000):return None
        if f['injectElementDataList']:
            if not public_intake or combine!=3:return None
            for ref in f['injectElementDataList']:
                child=nodes.get(key(ref)) if not ref.get('null') else None
                if not child or child['source']['type']!='ConfigTChangePropertyElementParams':return None
                c=child['data']['fields'];cp=c['formulaParams']['fields']
                if (c['time']!=-1 or c['combineNumber']!=1 or c['snapshot'] or c['attributeID']['rawValue']<=0 or
                    any(c[k]['rawValue']!=v for k,v in (('combineType',4),('calculateType',1),('frequencyType',0),
                        ('changeType',0),('checkType',0),('clearType',0),('inheritType',0),('executeTargetType',0))) or
                    any(c[k] for k in ('defaultConditions','changePeopertyConditionArrayDatas','cancelWithTags','stateType','mutuallyExclusiveId')) or
                    cp['function_1']!=1 or cp['function_2']!=5 or cp['formulaParamValues'][6]!=10000):return None
                owned_children.add(key(ref))
            owned_markers.add(marker_key)
    covered={key(ref) for ref in roots}|owned_children;producers=set();consumed=set();has_consumer=False
    watched_marks=set();timer_source=None;timer_mark_reads=set()
    shared_marks={o['data']['fields']['elementConfigId'] for o in owner_definitions if o['source']['type']=='ConfigTStackElementParams'}
    def mark_read(formula_id,parameters):
        operands=[i for i in programs.get(formula_id,{}).get('formula',[]) if i['elementType']==1]
        if len(operands)!=1:return None
        i=operands[0];index=-i['customInt']
        if (i['targetType'],i['typeInt'],i['prefix'],i['isFilter'])!=(1,-1,1,0) or not 0<index<len(parameters):return None
        element_id=parameters[index]
        return element_id if element_id in shared_marks else None
    def dispel(o,layer):
        f=o['data']['fields'];p=f['formulaParams']['fields']
        if (o['source']['type']!='ConfigTImmuneElementParams' or f['destroySelf']!=-1 or f['snapshot'] or
            any(f[k]['rawValue']!=v for k,v in (('immuneLayerType',layer),('elementImmuneType',1),('immuneType',1),('immuneCampType',0),('executeTargetType',0))) or
            p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or not f['elementDataList']):return None
        refs=[key(ref) for ref in f['elementDataList'] if not ref.get('null')]
        return refs if len(refs)==len(set(refs))==len(f['elementDataList']) and all(k in marker_nodes for k in refs) else None
    def property_row(o,allow_exit):
        f=o['data']['fields'];p=f['formulaParams']['fields']
        return (o['source']['type']=='ConfigTChangePropertyElementParams' and f['time']>0 and not f['snapshot'] and
            f['combineType']['rawValue']==3 and f['clearType']['rawValue'] in ((0,74) if allow_exit else (0,)) and
            not f['inheritType']['rawValue'] and not f['executeTargetType']['rawValue'] and
            not f['defaultConditions'] and not f['changePeopertyConditionArrayDatas'] and p['function_1']==1 and p['formulaParamValues'][6]==10000)
    for ref in roots:
        root=nodes.get(key(ref))
        if not root or root['source']['type']!='ConfigTTriggerElementParams':return None
        f=root['data']['fields'];p=f['formulaParams']['fields'];event=f['triggerParam1']
        timer=owned_markers and f['triggerType']['rawValue']==0 and event==1
        if (not timer and event not in (5,6,10) or f['duration']!=-1 or f['triggerCounter']!=-1 or f['triggerIntervalTimes']<0 or f['triggerInv']<0 or
            any(f[k]['rawValue']!=v for k,v in (('triggerType',0 if timer else 1),('triggerTargetType',0),('triggerConditionType',0),('combineType',3),
                ('clearType',0),('inheritType',0),('executeTargetType',0))) or
            any(f[k] for k in ('triggerTargetParam1','triggerTargetParam2','stateType','mutuallyExclusiveId','snapshot','cancelWithTags',
                'zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList')) or p['function_1']!=1 or p['formulaParamValues'][6]!=10000):return None
        conditions={}
        for entry in f['triggerConditionList']:
            c=entry['fields'];kind=c['conditionParam1'];value=c['conditionParam2']
            if value<=0 or c['conditionParam3'] or c['conditionParam4'] or c['conditionParamList']:return None
            conditions.setdefault(kind,[]).append(value)
        effects=[]
        for entry in f['triggerEffectList']:
            e=entry['fields'];target=e['targetType']['rawValue'];uid=e['targetElementUID'];k=key(uid) if not uid.get('null') else None
            if (k not in nodes or e['effectType']['rawValue'] or target not in (0,15) or
                any(e[q] for q in ('param1','param2','param3','param4','param5','fParam1','bParam1','bParam2','bParam3','considerInterrupt'))):return None
            covered.add(k);effects.append((target,k,nodes[k]))
        if timer:
            if (timer_source or set(conditions)!={10000} or len(effects)!=1 or effects[0][0]!=0 or f['triggerParam2']<=0 or
                f['timeExeFirstFrame'] or f['triggerIntervalTimes']!=1 or f['triggerInv'] or f['triggerFrequency'] or f['deleteChildElement']):return None
            refs=dispel(effects[0][2],0)
            if not refs or set(refs)!=owned_markers:return None
            timer_mark_reads={mark_read(id,p['formulaParamValues']) for id in conditions[10000]}
            if None in timer_mark_reads:return None
            timer_source=root['source'];consumed.update(refs);has_consumer=True
            continue
        if owned_markers and event==10 and set(conditions)=={13,10000} and all(len(v)==1 for v in conditions.values()):
            expected=conditions[13][0]
            if (len(effects)!=1 or effects[0][0]!=0 or effects[0][1] not in owned_markers or
                mark_read(conditions[10000][0],p['formulaParamValues'])!=expected):return None
            watched_marks.add(expected);producers.add(effects[0][1]);continue
        if (event==6 and set(conditions)=={11} and len(conditions[11])==1 or event==10 and set(conditions)=={8,14} and
            (len(conditions[8])==1 or public_intake and len(conditions[8])==len(set(conditions[8]))) and conditions[14]==[2]):
            if len(effects)!=1 or effects[0][0]!=0 or effects[0][1] not in marker_nodes:return None
            target,k,o=effects[0]
            if o['data']['fields']['combineType']['rawValue']!=(3 if event==6 else 4):return None
            producers.add(k);continue
        if len(effects)!=2:return None
        if event==5 and set(conditions)=={11} and len(conditions[11])==1 and effects[0][0]==15 and effects[1][0]==0 and property_row(effects[0][2],False):
            refs=dispel(effects[1][2],1)
            if not refs or len(refs)!=1 or nodes[refs[0]]['data']['fields']['combineType']['rawValue']!=4:return None
            cp=effects[0][2]['data']['fields']['formulaParams']['fields']
            formula=programs.get(cp['function_2'],{}).get('formula',[])
            if len(formula)!=3:return None
            count,coefficient,mul=formula;index=-count['customInt']
            if ((count['elementType'],count['targetType'],count['typeInt'],count['prefix'],count['isFilter'])!=(1,1,-1,1,0) or
                not 0<index<len(cp['formulaParamValues']) or cp['formulaParamValues'][index]!=nodes[refs[0]]['data']['fields']['elementConfigId'] or
                (coefficient['elementType'],coefficient['typeInt'],coefficient['prefix'])!=(3,0,1) or (mul['elementType'],mul['typeInt'])!=(2,8)):return None
        elif event==10 and set(conditions)=={7} and all(e[0]==0 for e in effects) and property_row(effects[1][2],bind_clear):
            refs=dispel(effects[0][2],0)
            if (not refs or len(refs)!=len(conditions[7]) or {nodes[k]['data']['fields']['elementConfigId'] for k in refs}!=set(conditions[7]) or
                any(nodes[k]['data']['fields']['combineType']['rawValue']!=3 for k in refs)):return None
            cp=effects[1][2]['data']['fields']['formulaParams']['fields'];formula=programs.get(cp['function_2'],{}).get('formula',[])
            if not formula or any(item['elementType']==1 for item in formula):return None
        else:return None
        consumed.update(refs);has_consumer=True
    definitions=[r for r in tables['skill'] if r['id']==skill_id]
    if len(definitions)!=1 or not has_consumer or producers!=consumed or producers!=set(marker_nodes) or covered!=set(nodes):return None
    if owned_markers and (not timer_source or watched_marks!=timer_mark_reads):return None
    return {'policy':'source-owner-marker-consumption-reference','rootSources':[nodes[key(ref)]['source'] for ref in roots],
        'markerSources':[o['source'] for o in marker_nodes.values()],'elementSources':[o['source'] for o in elements],
        **({'timerSource':timer_source} if timer_source else {}),
        'skillDefinition':definitions[0]}

def deal_break_chain_program(elements,roots,skill_id):
    """Bind actual DealBreak listeners, including a skill-slot opener for SelfPet."""
    if not public_intake or len(roots)!=2 or len(elements)!=4:return None
    nodes={key(o['source']):o for o in elements}
    triggers={k:o for k,o in nodes.items() if o['source']['type']=='ConfigTTriggerElementParams'}
    if len(triggers)!=3:return None
    def payload(node,event_type,registration,target_type):
        f=node['data']['fields'];p=f['formulaParams']['fields']
        if (f['triggerParam1']!=event_type or f['duration']!=-1 or f['triggerCounter']!=-1 or
            f['triggerIntervalTimes'] not in (0,1) or f['triggerInv']<0 or
            any(f[k]['rawValue']!=v for k,v in (('triggerType',1),('triggerTargetType',registration),('triggerConditionType',0),
                ('combineType',3),('clearType',0),('inheritType',0),('executeTargetType',0))) or
            any(f[k] for k in ('triggerTargetParam1','triggerTargetParam2','snapshot','stateType','mutuallyExclusiveId','exitBattleClear',
                'deleteChildElement','cancelWithTags','zeroEffectList','finishEffectList','zeroTriggerConditionList','finishTriggerConditionList')) or
            f['autoGenerateTags'] or any(tag in (1000,1001,1002) for tag in f['types']) or
            p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or len(f['triggerEffectList'])!=1):return None
        e=f['triggerEffectList'][0]['fields'];ref=e['targetElementUID']
        if (ref.get('null') or e['effectType']['rawValue'] or e['targetType']['rawValue']!=target_type or
            any(e[k] for k in ('param1','param2','param3','param4','param5','fParam1','bParam1','bParam2','bParam3','considerInterrupt'))):return None
        return nodes.get(key(ref))
    direct=[triggers[key(ref)] for ref in roots if key(ref) in triggers and triggers[key(ref)]['data']['fields']['triggerParam1']==54]
    opener=[triggers[key(ref)] for ref in roots if key(ref) in triggers and triggers[key(ref)]['data']['fields']['triggerParam1']==5]
    if len(direct)!=1 or len(opener)!=1:return None
    party=payload(direct[0],54,0,15);pet=payload(opener[0],5,0,0)
    if not party or not pet or key(pet['source']) not in triggers or payload(pet,54,9,15)!=party:return None
    conditions=opener[0]['data']['fields']['triggerConditionList']
    if len(conditions)!=1 or any(n['data']['fields']['triggerConditionList'] for n in (*direct,pet)):return None
    c=conditions[0]['fields']
    if c['conditionParam1']!=6 or c['conditionParam2']<=0 or any(c[k] for k in ('conditionParamList','conditionParam3','conditionParam4')):return None
    f=party['data']['fields'];p=f['formulaParams']['fields']
    if (party['source']['type']!='ConfigTChangePropertyElementParams' or f['time']<=0 or f['snapshot'] or
        any(f[k]['rawValue']!=v for k,v in (('combineType',3),('changeType',0),('clearType',0),('inheritType',0),
            ('executeTargetType',0),('attributeID',1),('calculateType',2),('checkType',0),('frequencyType',0))) or
        any(f[k] for k in ('defaultConditions','defaultPropertyTags','changePeopertyConditionArrayDatas','cancelWithTags')) or
        p['function_1']!=1 or p['function_2']!=3 or p['formulaParamValues'][6]!=10000):return None
    definitions=[r for r in tables['skill'] if r['id']==skill_id]
    if len(definitions)!=1:return None
    return {'policy':'source-owner-damage-chain-reference','dealBreak':True,'rootSources':[nodes[key(ref)]['source'] for ref in roots],
        'listenerSources':[o['source'] for o in triggers.values()],'commonTargetElementIds':[],
        'elementSources':[o['source'] for o in elements],'skillDefinition':definitions[0]}


def damage_chain_program(elements,roots,skill_id):
    """Bind closed real-damage graphs without compiling speculative hit events."""
    if not args.source or not roots:return None
    nodes={key(o['source']):o for o in elements}
    root_keys={key(ref) for ref in roots};covered=set(root_keys)
    mark_window=(public_intake and len(roots)==1 and
        nodes[key(roots[0])]['data']['fields'].get('triggerParam1')==10)
    shared_marks={o['data']['fields']['elementConfigId'] for o in owner_definitions
        if o['source']['type']=='ConfigTStackElementParams' and 1001 in o['data']['fields']['types']}
    visited=set();produced=set();consumed=set();target_ids=set();opened=set()
    queue=[(key(ref),False) for ref in roots]
    def property_row(o,combine):
        if o['source']['type']!='ConfigTChangePropertyElementParams':return False
        f=o['data']['fields'];p=f['formulaParams']['fields']
        return (f['time']>0 and f['combineType']['rawValue']==combine and not f['snapshot'] and
            not f['clearType']['rawValue'] and not f['inheritType']['rawValue'] and not f['executeTargetType']['rawValue'] and
            not f['mutuallyExclusiveId'] and not f['defaultConditions'] and not f['changePeopertyConditionArrayDatas'] and
            p['function_1']==1 and p['formulaParamValues'][6]==10000 and p['function_2'] in (3,5))
    while queue:
        k,nested=queue.pop(0);o=nodes.get(k)
        if k in visited or not o or o['source']['type']!='ConfigTTriggerElementParams':return None
        visited.add(k);f=o['data']['fields'];p=f['formulaParams']['fields'];event=f['triggerParam1'];mode=f['triggerConditionType']['rawValue']
        accepted_events=((5,) if nested else (10,)) if mark_window else ((1,) if nested else (2,5))
        if (event not in accepted_events or (f['duration']<=0 if nested else f['duration']!=-1) or
            f['triggerCounter']!=-1 or f['triggerIntervalTimes']!=1 or f['triggerInv']<0 or
            any(f[k]['rawValue']!=v for k,v in (('triggerType',1),('triggerTargetType',0),('combineType',3),('clearType',0),
                ('inheritType',0),('executeTargetType',0))) or
            any(f[k] for k in ('triggerTargetParam1','triggerTargetParam2','stateType','mutuallyExclusiveId','snapshot','cancelWithTags',
                'zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList')) or
            p['function_1']!=1 or p['formulaParamValues'][6]!=10000):return None
        conditions={}
        for entry in f['triggerConditionList']:
            c=entry['fields'];kind=c['conditionParam1'];value=c['conditionParam2']
            if value<=0 or c['conditionParam3'] or c['conditionParam4'] or c['conditionParamList']:return None
            conditions.setdefault(kind,[]).append(value)
        effects=[]
        for entry in f['triggerEffectList']:
            e=entry['fields'];target=e['targetType']['rawValue'];uid=e['targetElementUID'];child=key(uid) if not uid.get('null') else None
            if (child not in nodes or e['effectType']['rawValue'] or target not in (0,15) or
                any(e[q] for q in ('param1','param2','param3','param4','param5','fParam1','bParam1','bParam2','bParam3','considerInterrupt'))):return None
            covered.add(child);effects.append((target,child,nodes[child]))
        if mark_window:
            if len(effects)!=1 or f['deleteChildElement']!=(not nested):return None
            target,child,source=effects[0]
            if nested:
                if mode!=1 or set(conditions)!={6,11} or any(len(v)!=1 for v in conditions.values()) or target!=15 or not property_row(source,3):return None
            elif (mode!=1 or set(conditions)!={13} or not set(conditions[13]).issubset(shared_marks) or target!=0 or
                  source['source']['type']!='ConfigTTriggerElementParams' or child in root_keys):
                return None
            else:
                opened.add(child);queue.append((child,True))
        elif event==5 and mode==1 and set(conditions)=={6,11} and all(len(v)==1 for v in conditions.values()):
            if len(effects)!=1 or effects[0][0]!=0 or not property_row(effects[0][2],4):return None
            produced.add(effects[0][1])
        elif event==2 and mode==0 and set(conditions)=={8,14,10000} and len(conditions[8])==2 and conditions[14]==[2] and len(conditions[10000])==1:
            if (len(effects)!=2 or effects[0][0] not in ((0,15) if public_intake else (0,)) or effects[1][0]!=0 or
                not property_row(effects[0][2],3) or effects[1][2]['source']['type']!='ConfigTImmuneElementParams'):return None
            c=effects[1][2]['data']['fields'];cp=c['formulaParams']['fields']
            if (c['destroySelf']!=-1 or c['snapshot'] or cp['function_1']!=1 or cp['formulaParamValues'][6]!=10000 or
                any(c[k]['rawValue']!=v for k,v in (('immuneLayerType',1),('elementImmuneType',1),('immuneType',1),('immuneCampType',0),('executeTargetType',0))) or
                len(c['elementDataList'])!=1 or c['elementDataList'][0].get('null')):return None
            ref=key(c['elementDataList'][0]);target=nodes.get(ref)
            if not target or not property_row(target,4):return None
            operands=[i for i in programs.get(conditions[10000][0],{}).get('formula',[]) if i['elementType']==1]
            if not operands or any(i['targetType']!=1 or i['typeInt']!=-1 or i['prefix']!=1 or i['isFilter'] or
                not 0<-i['customInt']<len(p['formulaParamValues']) or
                p['formulaParamValues'][-i['customInt']]!=target['data']['fields']['elementConfigId'] for i in operands):return None
            consumed.add(ref)
        elif event==2 and mode==1 and set(conditions)=={12}:
            if (len(effects)!=1 or effects[0][0]!=0 or effects[0][2]['source']['type']!='ConfigTTriggerElementParams' or
                effects[0][1] in root_keys or effects[0][1] in opened):return None
            opened.add(effects[0][1]);queue.append((effects[0][1],True));target_ids.update(conditions[12])
        elif event==1 and nested and mode==0 and set(conditions)=={11} and len(conditions[11])==1:
            if len(effects)!=1 or effects[0][0]!=15 or not property_row(effects[0][2],3):return None
        else:return None
    if target_ids:
        common=read(root/'fixtures/client-intake/cn-common-consume-2451868.json')
        if common['sourceSnapshotId']!=current['id'] or not target_ids.issubset(set(common['rootElementIds'])):return None
    definitions=[r for r in tables['skill'] if r['id']==skill_id]
    if len(definitions)!=1 or not (consumed or opened) or produced!=consumed or covered!=set(nodes):return None
    return {'policy':'source-owner-damage-chain-reference','rootSources':[nodes[key(ref)]['source'] for ref in roots],
        'listenerSources':[o['source'] for k,o in nodes.items() if k in visited],
        **({'markWindow':True} if mark_window else {}),
        'commonTargetElementIds':sorted(target_ids),'elementSources':[o['source'] for o in elements],'skillDefinition':definitions[0]}

def defeat_heal_program(elements,roots,skill_id):
    if not args.source or len(roots)!=1 or len(elements)!=2:return None
    nodes={key(o['source']):o for o in elements};root=nodes.get(key(roots[0]))
    if not root or root['source']['type']!='ConfigTTriggerElementParams':return None
    f=root['data']['fields'];p=f['formulaParams']['fields']
    if (f['triggerParam1']!=32 or f['duration']!=-1 or f['triggerCounter']!=-1 or f['triggerIntervalTimes'] not in (0,1) or f['triggerInv'] or
        any(f[k]['rawValue']!=v for k,v in (('triggerType',1),('triggerTargetType',0),('triggerConditionType',0),('combineType',3),
            ('clearType',0),('inheritType',0),('executeTargetType',0))) or
        any(f[k] for k in ('triggerTargetParam1','triggerTargetParam2','deleteChildElement','snapshot','stateType','mutuallyExclusiveId',
            'triggerConditionList','zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList','cancelWithTags')) or
        p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or len(f['triggerEffectList'])!=1):return None
    e=f['triggerEffectList'][0]['fields'];uid=e['targetElementUID'];heal=nodes.get(key(uid)) if not uid.get('null') else None
    if (not heal or heal['source']['type']!='ConfigTDamageElementParams' or e['targetType']['rawValue'] or e['effectType']['rawValue'] or
        any(e[k] for k in ('considerInterrupt','bParam1','bParam2','bParam3','param1','param2','param3','param4','param5','fParam1'))):return None
    c=heal['data']['fields'];cp=c['formulaParams']['fields']
    formula=programs.get(cp['function_2'],{}).get('formula',[]);operands=[x for x in formula if x['elementType']==1]
    if (c['damageType']['rawValue']!=5 or c['damageSourceType']['rawValue'] or c['snapshot'] or c['isLasting'] or c['minimunHpValue'] or
        c['recoverSP'] or cp['function_1']!=1 or cp['formulaParamValues'][6]!=10000 or cp['function_2']!=104 or not operands or
        any((x['targetType'],x['typeInt'],x['prefix'],x['customInt'],x['isFilter'])!=(1,5,1,0,0) for x in operands)):return None
    definitions=[r for r in tables['skill'] if r['id']==skill_id]
    if len(definitions)!=1:return None
    return {'policy':'source-owner-settled-defeat-heal-reference','rootSource':root['source'],
        'elementSources':[root['source'],heal['source']],'skillDefinition':definitions[0]}

def fixed_battle_property_program(elements,roots,skill_id):
    if not (args.source_exit_reference or public_intake) or not args.source or len(roots)!=2 or len(elements)!=4:return None
    logic=[r for r in logic_rows if r['skillId']==skill_id]
    if len(logic)!=1 or (logic[0]['skillLogicType'],logic[0]['skillTag'],logic[0]['skillValidityCondition'],
        logic[0]['cleanupElementsOnSkillEnd'])!=(6,'202','2',''):return None
    nodes={key(o['source']):o for o in elements}
    listeners=[nodes.get(key(ref)) for ref in roots]
    if any(not o or o['source']['type']!='ConfigTTriggerElementParams' for o in listeners):return None
    by_event={}
    for o in listeners:
        f=o['data']['fields'];p=f['formulaParams']['fields'];t=(f['triggerType']['rawValue'],f['triggerParam1'])
        if (t not in ((0,1),(1,4)) or t in by_event or f['duration']!=-1 or f['triggerCounter']!=-1 or
            f['triggerIntervalTimes'] not in (0,1) or f['triggerInv']<0 or f['triggerFrequency']<0 or
            any(f[k]['rawValue']!=v for k,v in (('triggerTargetType',0),('triggerConditionType',0),('combineType',3),
                ('clearType',66 if t==(0,1) else 0),('inheritType',0),('executeTargetType',0))) or
            f['deleteChildElement']!=(t==(0,1)) or
            any(f[k] for k in ('triggerTargetParam1','triggerTargetParam2','stateType','mutuallyExclusiveId','snapshot','cancelWithTags',
                'triggerConditionList','zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList')) or
            p['function_1']!=1 or p['formulaParamValues'][6]!=10000 or len(f['triggerEffectList'])!=1 or
            (t==(0,1) and (f['triggerParam2']<=0 or f['triggerInv']))):return None
        e=f['triggerEffectList'][0]['fields'];uid=e['targetElementUID'];child=nodes.get(key(uid)) if not uid.get('null') else None
        if (not child or e['targetType']['rawValue'] or e['effectType']['rawValue'] or
            any(e[k] for k in ('considerInterrupt','bParam1','bParam2','bParam3','param1','param2','param3','param4','param5','fParam1'))):return None
        by_event[t]=(o,child)
    timer,prop=by_event[(0,1)];receive,immune=by_event[(1,4)]
    if prop['source']['type']!='ConfigTChangePropertyElementParams' or immune['source']['type']!='ConfigTImmuneElementParams':return None
    c=prop['data']['fields'];cp=c['formulaParams']['fields'];i=immune['data']['fields'];ip=i['formulaParams']['fields']
    if (c['time']!=-1 or c['snapshot'] or c['frequency'] or c['mutuallyExclusiveId'] or c['stateType'] or
        any(c[k]['rawValue']!=v for k,v in (('clearType',74),('combineType',3),('inheritType',0),('executeTargetType',0))) or
        any(c[k] for k in ('cancelWithTags','defaultConditions','changePeopertyConditionArrayDatas')) or
        cp['function_1']!=1 or cp['formulaParamValues'][6]!=10000 or cp['function_2'] not in (3,5) or
        any(i[k]['rawValue']!=v for k,v in (('immuneType',2),('elementImmuneType',1),('immuneLayerType',1),('immuneCampType',0),('executeTargetType',0))) or
        i['destroySelf']!=-1 or i['snapshot'] or ip['function_1']!=1 or ip['function_2']!=5 or ip['formulaParamValues'][6]!=10000 or
        ip['formulaParamValues'][0]<=0 or len(i['elementDataList'])!=1 or i['elementDataList'][0].get('null') or
        key(i['elementDataList'][0])!=key(prop['source'])):return None
    definitions=[r for r in tables['skill'] if r['id']==skill_id]
    if len(definitions)!=1:return None
    return {'policy':'source-fixed-battle-owner-property-reference','validityCondition':2,'noIncomingReference':True,
        'rootSources':[o['source'] for o in listeners],'timerSource':timer['source'],'receiveSource':receive['source'],
        'propertySource':prop['source'],'elementSources':[o['source'] for o in elements],'skillDefinition':definitions[0]}

def split_owned_property_branch(elements,roots):
    """Recognize a closed owned Buff beside independent injected roots."""
    if not public_intake or len(roots)<2:return elements,None
    nodes={key(o['source']):o for o in elements}
    for ref in roots:
        root=nodes[key(ref)]
        children=list(refs(root['data']))
        if len(children)!=1:continue
        buff=nodes.get(key(children[0]))
        if not buff or buff['source']['type']!='ConfigTBuffElementParams':continue
        properties=list(refs(buff['data']))
        if len(properties)!=1:continue
        child=nodes.get(key(properties[0]))
        if not child or list(refs(child['data'])):continue
        branch=[root,buff,child]
        branch_keys={key(o['source']) for o in branch}
        if any(key(other) in branch_keys for other in roots if key(other)!=key(ref)):continue
        rest=[o for o in elements if key(o['source']) not in branch_keys]
        if any(key(ref) in branch_keys for o in rest for ref in refs(o['data'])):continue
        owned=compiler.compile_owned_property_buff(branch,build=mechanics_build)
        if owned:return rest,owned
    return elements,None


def compile_profile(skill_id,level,extra):
    level_rows=[r for r in tables['skill_level'] if r['skillId']==skill_id and r['level']==level]
    configuration_fallback=None
    if public_intake and not level_rows and any(r['skillId']==extra.get('skillEntryId') for r in tables['accessory_skillEntry']):
        source_skill=[row for row in tables['skill'] if row['id']==skill_id and row['parentSkill']==0]
        base_level=[row for row in tables['skill_level'] if row['skillId']==skill_id and row['level']==1]
        logic=[row for row in tables['skillsub_logic'] if row['skillId']==skill_id and row['skillLogicType']==6]
        if len(source_skill)==len(base_level)==len(logic)==1 and skill_id in controls:
            # AliveSkillSystem.LoadPassiveSkill uses the level-one configuration
            # for a missing non-inherited row and still passes the actual level to SetLevel.
            level_rows=base_level
            configuration_fallback={'policy':'source-passive-level-one-configuration-fallback',
                'configurationLevelRowId':base_level[0]['id'],'effectiveLevel':level}
    control=controls.get(level_rows[0]['subSkillId']) if len(level_rows)==1 else None
    roots,reasons,root_branches=roots_for(control)
    seen=set();queue=list(roots);elements=[]
    while queue:
        ref=queue.pop(0);k=key(ref)
        if k in seen:continue
        seen.add(k);obj=objects.get(k)
        if not obj:reasons.append('injected-element-reference-missing');continue
        elements.append(obj)
        queue.extend(refs(obj['data']))
    overrides=[r for r in tables['skillsub_ele_value'] if r['skillId']==skill_id and r['level']==level]
    timed=timed_effect_root(elements,roots,skill_id) if not reasons else None
    timed_damage=timed if timed and 'listenerSources' in timed else None
    timed_property=timed if timed and 'propertySources' in timed else None
    reachable={o['data']['fields']['elementConfigId'] for o in elements}
    # The source skill can have overrides for another branch absent from this
    # closed passive graph. Keep those rows for provenance, bind only live leaves.
    used_overrides=[r for r in overrides if r['elementId'] in reachable] if timed_property else overrides
    try:elements=compiler.apply_grade_overrides(elements,used_overrides,build=mechanics_build)
    except ValueError as error:reasons.append(str(error))
    fixed_scene=native_fixed_boss_effects(elements,roots,skill_id,[d for d in tables['skill'] if d['id']==skill_id]) if (
        (args.discover_fixed_boss_effects or public_intake) and not reasons) else None
    source_clear=any(o['source']['type']=='ConfigTChangePropertyElementParams' and o['data']['fields']['clearType']['rawValue']==74 for o in elements)
    fixed_battle=fixed_battle_property_program(elements,roots,skill_id) if not reasons and not any(r['overrideDuration'] for r in used_overrides) else None
    bind_clear=bool(fixed_battle)
    if source_clear and args.source_exit_reference and not bind_clear:
        if not source_exit_passive(logic_rows,skill_id):
            reasons.append('source-passive-lifetime-not-bound')
        else:bind_clear=True
    if source_clear and args.discover_native_team_effects and not bind_clear:
        bind_clear=source_exit_passive(tables.get('skillsub_logic',[]),skill_id)
    graph=elements if not timed_damage else [o for o in elements if key(o['source'])!=key(timed_damage['rootSource'])]
    ordinary_graph,owned=split_owned_property_branch(graph,roots) if not reasons else (graph,None)
    profile=compiler.compile_effects({'build':mechanics_build,'sets':[{'setId':extra.get('setId'),'skillId':skill_id,'objects':ordinary_graph}],
        'formulaPrograms':programs,'nativeOwnerElementDefinitions':owner_definitions,'nativeAfterGetSpReference':bool(args.source),
        'nativeHeroAcquisitionReference':bool(args.source),
        'nativeDamageWindowChildren':[(s['assetPath'],s['localId']) for s in timed_damage['listenerSources']] if timed_damage else (),
        'nativeTimePropertyRoots':[(roots[0]['assetPath'],roots[0]['localId'])] if timed_property else (),
        'nativeTeamShieldReference':bool(args.source),'nativeDamageSlotReference':bool(args.source)},source_exit_reference=bind_clear)['sets'][0]
    if owned:
        profile['nativeOwnedBuff']=owned['nativeOwnedBuff']
        root_order={key(ref):index for index,ref in enumerate(roots)}
        profile['rules']=sorted([*profile['rules'],*owned['rules']],key=lambda r:root_order[key(r['source'])])
    if timed_damage:
        rules=profile['rules']
        leaves={key(e['source']) for r in rules for e in r['effects']}
        level_nodes={o['data']['fields']['elementConfigId'] for o in graph if key(o['source']) in leaves}
        if (profile['supported'] and {key(r['source']) for r in rules}=={key(ref) for ref in timed_damage['listenerSources']} and
            {key(o['source']) for o in graph}=={key(r['source']) for r in rules}|leaves and
            all(r['registrationTargetType']==0 and not r['clearOnExitBattle'] and not r['deleteChildrenOnReset'] and
                all(not e.get('kind') and e['targetType'] in (0,15) and e['clearType']==0 for e in r['effects']) for r in rules) and
            all(r['elementId'] in level_nodes for r in overrides)):
            # A finite listener is opened only by the timer. Do not give the
            # legacy equipment dispatcher a second, always-open copy.
            profile.update(rules=[],nativeTimedDamage=timed_damage)
        else:reasons.append('timed-owner-damage-window-binding-pending')
    if timed_property:
        rules=profile['rules']
        leaves={key(ref) for ref in timed_property['propertySources']}
        if (profile['supported'] and len(rules)==1 and rules[0]['triggerKind']=='timer-attempt' and
            {key(e['source']) for e in rules[0]['effects']}==leaves and {key(o['source']) for o in graph}=={key(roots[0])}|leaves and
            all(r['overrideDuration']==0 for r in used_overrides)):
            profile.update(rules=[],nativeTimedProperty={**timed_property,
                'unreferencedOverrideRowIds':[r['id'] for r in overrides if r['elementId'] not in reachable]})
        else:reasons.append('timed-owner-property-binding-pending')
    if any(r['eventType'] in (9,40) for r in profile['rules']):
        acquisition=acquisition_root(elements,roots,profile['rules'],skill_id)
        if acquisition and not any(r['overrideDuration'] for r in used_overrides):profile['nativeAcquisitionEffects']=acquisition
        else:reasons.append('native-acquisition-root-binding-pending')
    marker=marker_effect_program(elements,roots,skill_id,bind_clear) if not reasons and not any(r['overrideDuration'] for r in used_overrides) else None
    if marker:profile.update(rules=[],issues=[],supported=True,nativeMarkerEffects=marker)
    damage_chain=(deal_break_chain_program(elements,roots,skill_id) or damage_chain_program(elements,roots,skill_id)) if (
        not marker and not reasons and not any(r['overrideDuration'] for r in used_overrides)) else None
    if damage_chain:profile.update(rules=[],issues=[],supported=True,nativeDamageChainEffects=damage_chain)
    defeat=defeat_heal_program(elements,roots,skill_id) if not marker and not damage_chain and not reasons and not any(r['overrideDuration'] for r in used_overrides) else None
    if defeat:profile.update(rules=[],issues=[],supported=True,nativeOnDefeatEffects=defeat)
    if fixed_battle:profile.update(rules=[],issues=[],supported=True,nativeFixedBattleEffects=fixed_battle)
    owner_queries=[q for rule in profile['rules'] for condition in rule['conditions'] for q in condition.get('nativeOwnerQueries',{}).values()]
    if owner_queries:
        profile['nativeOwnerQuerySources']=list({key(q['source']):q['source'] for q in owner_queries}.values())
        profile['nativeOwnerEffectSources']=list({key(e['source']):e['source'] for r in profile['rules'] for e in r['effects']}.values())
    if args.before_damage_reference and profile['supported'] and not reasons:
        self_property=(owner_queries and profile['rules'] and not any(r['eventType']!=1 or r['registrationTargetType']!=0 or r['counterLimit']!=-1 or
            any(e.get('kind') or e['targetType']!=0 or e['clearType']!=0 or e['durationMs']!=50 or e['maxStacks']!=1 or
                any(m['attributeId']!=59 or m['bucket']!='dynamicExtra' or m['propertyTags'] for m in e['modifiers']) for e in r['effects'])
            for r in profile['rules']))
        party_property=(len(roots)==1 and len(elements)==2 and len(profile['rules'])==1 and all(
            r['eventType']==1 and r['registrationTargetType']==0 and r['counterLimit']==-1 and r['cooldownMs']==100 and
            r['conditionMode']==0 and len(r['conditions'])==1 and r['conditions'][0]['conditionParam1']==8 and
            r['conditions'][0]['conditionParam2']==35 and len(r['effects'])==1 and all(
                not e.get('kind') and e['targetType']==15 and e['clearType']==0 and e['durationMs']==6000 and
                e['stackMode']=='replace' and e['maxStacks']==1 and len(e['modifiers'])==1 and all(
                    m['attributeId']==229 and m['bucket']=='dynamicExtra' and not m['propertyTags'] for m in e['modifiers']) for e in r['effects'])
            for r in profile['rules']))
        if not self_property and not party_property:raise ValueError('当前伤前属性形状未绑定')
        definitions=[r for r in tables['skill'] if r['id']==skill_id]
        if len(definitions)!=1:raise ValueError('伤前属性缺少当前技能定义')
        profile['nativeBeforeDamageProperty']={'policy':'source-before-damage-party-property-reference' if party_property else 'source-before-damage-self-property-reference',
            'elementSources':list({key(e['source']):e['source'] for r in profile['rules'] for e in r['effects']}.values()),'skillDefinition':definitions[0]}
    if profile.get('nativeOwnedBuff'):
        definitions=[r for r in tables['skill'] if r['id']==skill_id]
        if len(definitions)!=1:raise ValueError('owned Buff skill definition missing')
        profile['nativeOwnedBuff']['skillDefinition']=definitions[0]
    if profile['supported'] and not reasons and any(e.get('kind')=='native-heal' for r in profile['rules'] for e in r['effects']):
        triggers=[o for o in elements if o['source']['type']=='ConfigTTriggerElementParams']
        definitions=[r for r in tables['skill'] if r['id']==skill_id]
        if len(elements)!=3 or len(triggers)!=1 or len(roots)!=1 or len(definitions)!=1 or len(profile['rules'])!=1:
            raise ValueError('技能前全队治疗需要完整单根三叶图')
        rule=profile['rules'][0];properties=[e for e in rule['effects'] if not e.get('kind')]
        if (len(rule['effects'])!=2 or len(properties)!=1 or
            properties[0]['targetType']!=15 or properties[0]['clearType']!=0 or
            properties[0]['stackMode']!='replace' or len(properties[0]['modifiers'])!=1 or
            properties[0]['modifiers'][0]['propertyTags']):raise ValueError('技能前全队属性与治疗形状未绑定')
        prop=properties[0];modifier=prop['modifiers'][0]
        before=(rule['eventType']==5 and prop['durationMs']==24000 and modifier['attributeId']==1 and modifier['bucket']=='dynamicPercent')
        after=(rule['eventType']==6 and rule['conditionMode']==0 and len(rule['conditions'])==1 and
            (rule['conditions'][0]['conditionParam1'],rule['conditions'][0]['conditionParam2'],prop['durationMs'],modifier['attributeId'],modifier['bucket']) in
            ((11,8,24000,1,'dynamicPercent'),(11,3,15000,8,'dynamicExtra')))
        if not (before or after):raise ValueError('全队技能属性与治疗形状未绑定')
        profile['nativeBeforeSkillEffects' if before else 'nativeAfterSkillEffects']={
            'policy':'source-before-skill-party-effects-reference' if before else 'source-after-skill-party-effects-reference','rootSource':triggers[0]['source'],
            'elementSources':[o['source'] for o in elements],'skillDefinition':definitions[0]}
    persistent=[] if fixed_battle else compiler.compile_persistent_properties(elements,source_exit_reference=bind_clear,build=mechanics_build)
    if persistent:profile.update(initialEffects=persistent,supported=True)
    if bind_clear and (persistent or profile['supported']):profile['sourceLifetimeReference']={'policy':'source-owner-clear-flags-reference',
        'validityCondition':2 if fixed_battle else 3,'controllingHeroRequired':False,'ordinaryEntryReinitializes':False,
        'sourceIdentity':'declared-in-battle-owner-reference' if fixed_battle else 'existing-hero-without-external-owner-reference',
        'serverReceiptObserved':False}
    if bind_clear and profile['supported'] and profile['rules'] and all(r['eventType']==2 for r in profile['rules']):
        definitions=[r for r in tables['skill'] if r['id']==skill_id]
        if len(definitions)!=1:raise ValueError('伤后属性缺少当前技能定义')
        profile['nativeAfterDamageProperty']={'policy':'source-after-damage-self-property-reference',
            'elementSources':list({key(e['source']):e['source'] for r in profile['rules'] for e in r['effects']}.values()),
            'skillDefinition':definitions[0]}
        if args.target_condition_reference or args.discover_native_team_effects:
            ids=list(dict.fromkeys(c['conditionParam2'] for r in profile['rules'] for c in r['conditions'] if c['conditionParam1']==12))
            target_refs=[]
            for element_id in ids:
                ref=target_condition_ref(element_id)
                if not ref:raise ValueError('目标条件没有唯一当前原始定义')
                target_refs.append(ref)
            profile['nativeAfterDamageProperty']['targetElementSources']=target_refs
    reaction=compiler.compile_actor_hp_reaction(elements,programs)
    if reaction:profile.update(rules=[],issues=[],supported=True,actorHpReaction=reaction)
    accumulated=accumulated_property_roots(elements,roots,skill_id)
    if accumulated:
        profile['nativeAccumulatedConsume']=accumulated
        if not profile['rules'] and not profile['issues'] and {key(ref) for ref in roots}=={key(ref) for ref in accumulated['rootSources']}:
            profile['supported']=True
    if args.after_skill_property_reference and args.source and profile['supported'] and len(profile['rules'])==1:
        r=profile['rules'][0]
        if (r['triggerKind']=='event' and r['eventType']==6 and r['registrationTargetType']==0 and r['counterLimit']==-1 and
            r['conditionMode']==0 and len(r['conditions'])==1 and
            (r['conditions'][0]['conditionParam1'],r['conditions'][0]['conditionParam2'])==(11,1) and
            len(r['effects'])==1 and all(not e.get('kind') and e['targetType']==0 and e['durationMs']==5000 and
                e['clearType']==0 and e['stackMode']=='stack' and e['maxStacks']==5 and len(e['modifiers'])==1 and
                all(m['attributeId'] in (8,52) and m['bucket']=='dynamicExtra' and not m['propertyTags'] for m in e['modifiers']) for e in r['effects'])):
            definitions=[d for d in tables['skill'] if d['id']==skill_id]
            if len(definitions)!=1:raise ValueError('实际停止属性缺少当前技能定义')
            profile['nativeAfterSkillProperty']={'policy':'source-main-player-stop-property-reference',
                'elementSources':[r['source']]+[e['source'] for e in r['effects']],'skillDefinition':definitions[0]}
    if args.before_skill_property_reference and profile['supported']:
        rules=profile['rules']
        r=rules[0] if len(rules)==1 else None
        if (not args.source or len(roots)!=1 or len(elements)!=2 or not r or
            r['triggerKind']!='event' or r['eventType']!=5 or r['registrationTargetType']!=0 or r['counterLimit']!=-1 or
            r['conditionMode']!=0 or len(r['conditions'])!=1 or
            (r['conditions'][0]['conditionParam1'],r['conditions'][0]['conditionParam2'])!=(11,2) or
            len(r['effects'])!=1 or any(e.get('kind') or e['targetType']!=0 or e['durationMs']!=6000 or
                e['clearType']!=0 or e['stackMode']!='stack' or e['maxStacks']!=4 or len(e['modifiers'])!=1 or
                any(m['attributeId']!=229 or m['bucket']!='dynamicPercent' or m['propertyTags'] for m in e['modifiers'])
                for e in r['effects'])):
            raise ValueError('重击开始属性需要当前单根及自身叠层源')
        definitions=[d for d in tables['skill'] if d['id']==skill_id]
        if len(definitions)!=1:raise ValueError('重击开始属性缺少当前技能定义')
        profile['nativeBeforeSkillEffects']={'policy':'source-before-skill-self-property-reference','rootSource':r['source'],
            'elementSources':[o['source'] for o in elements],'skillDefinition':definitions[0]}
    # Bind current ordinary leaf programs to the same native trigger entry
    # used by character skills; the item ID only selects the source graph.
    if args.source and profile['supported'] and not reasons and len(roots)==1 and len(elements)==2 and len(profile['rules'])==1:
        r=profile['rules'][0]
        effect=r['effects'][0] if len(r['effects'])==1 else None
        party_property=(r['eventType']==5 and r['conditions'] and
            all(c['conditionParam1']==11 and c['conditionParam2']>0 for c in r['conditions']) and
            effect and not effect.get('kind') and effect['targetType']==15 and effect['clearType']==0)
        self_exit_property=(r['eventType']==5 and bind_clear and r['conditions'] and
            all(c['conditionParam1']==11 and c['conditionParam2']>0 for c in r['conditions']) and
            effect and not effect.get('kind') and effect['targetType']==0 and effect.get('sourceClearPolicy')=='source-owner-clear-flags-reference')
        damage_slot_property=(r['eventType']==2 and any(c['conditionParam1']==6 for c in r['conditions']) and
            all(c['conditionParam1'] in (6,11) and c['conditionParam2']>=0 for c in r['conditions']) and
            effect and not effect.get('kind') and effect['targetType']==0 and effect['clearType']==0)
        get_sp=(r['eventType']==10 and effect and effect.get('kind')=='native-sp')
        team_shield=(r['eventType']==5 and effect and effect.get('kind')=='native-team-shield')
        if (r['triggerKind']=='event' and r['registrationTargetType']==0 and r['counterLimit']==-1 and
            not r['clearOnExitBattle'] and (party_property or self_exit_property or damage_slot_property or get_sp or team_shield)):
            trigger=next(o for o in elements if key(o['source'])==key(r['source']))['data']['fields']
            child=next(o for o in elements if key(o['source'])==key(effect['source']))['data']['fields']
            injection=trigger['triggerEffectList'][0]['fields']
            if (trigger['combineType']['rawValue']==3 and trigger['clearType']['rawValue']==0 and trigger['inheritType']['rawValue']==0 and
                trigger['executeTargetType']['rawValue']==0 and trigger['triggerTargetParam1']==trigger['triggerTargetParam2']==0 and
                trigger['formulaParams']['fields']['function_1']==1 and trigger['formulaParams']['fields']['formulaParamValues'][6]==10000 and
                not any(injection[k] for k in ('considerInterrupt','bParam1','bParam2','bParam3','param1','param2','param3','param4','param5','fParam1')) and
                child['inheritType']['rawValue']==0 and child['executeTargetType']['rawValue']==0 and not child['snapshot'] and
                child['mutuallyExclusiveId']==0 and not child['cancelWithTags'] and
                ((party_property or self_exit_property or damage_slot_property) and
                    child['frequency']==child['checkType']['rawValue']==0 and not child['changePeopertyConditionArrayDatas'] and
                    (damage_slot_property or not child['defaultPropertyTags']) or
                 get_sp and not trigger['deleteChildElement'] and trigger['sustainElement']==0 and child['elementType']['rawValue']==9 and
                    child['combineType']['rawValue'] in (1,3,4) and not child['isLasting'] and child['stateType']==child['maxCount']==0 or
                 team_shield and not trigger['deleteChildElement'])):
                definitions=[d for d in tables['skill'] if d['id']==skill_id]
                if len(definitions)!=1:raise ValueError('原生装配触发缺少当前技能定义')
                profile['nativeAfterGetEffects' if get_sp else 'nativeAfterDamageProperty' if damage_slot_property else 'nativeBeforeSkillEffects']={
                    'policy':'source-after-element-get-sp-reference' if get_sp else
                        'source-before-skill-shared-shield-reference' if team_shield else
                        'source-after-damage-self-property-reference' if damage_slot_property else
                        'source-before-skill-self-property-reference' if self_exit_property else 'source-before-skill-party-effects-reference',
                    **({} if damage_slot_property else {'rootSource':r['source']}),
                    'elementSources':[effect['source']] if damage_slot_property else [o['source'] for o in elements],
                    'skillDefinition':definitions[0]}
    if any(e.get('kind')=='native-sp' for r in profile['rules'] if r['eventType']==10 for e in r['effects']) and not profile.get('nativeAfterGetEffects'):
        reasons.append('native-get-sp-root-binding-pending')
    if any(e.get('kind')=='native-team-shield' for r in profile['rules'] for e in r['effects']) and not profile.get('nativeBeforeSkillEffects'):
        reasons.append('native-team-shield-root-binding-pending')
    if any(r['eventType']==2 and any(c['conditionParam1']==6 for c in r['conditions']) for r in profile['rules']) and not profile.get('nativeAfterDamageProperty'):
        reasons.append('native-damage-skill-slot-binding-pending')
    # Every actual Self root must have an execution path. A compiled Trigger
    # cannot silently stand in for another, independently injected root.
    accounted={key(r['source']) for r in profile['rules']}
    accounted.update(key(e['source']) for e in profile.get('initialEffects',[]))
    if accumulated:accounted.update(key(ref) for ref in accumulated['rootSources'])
    if profile.get('nativeTimedDamage') or profile.get('nativeTimedProperty'):accounted.add(key(timed['rootSource']))
    if profile.get('nativeAcquisitionEffects'):accounted.add(key(profile['nativeAcquisitionEffects']['rootSource']))
    if marker:accounted.update(key(ref) for ref in marker['rootSources'])
    if damage_chain:accounted.update(key(ref) for ref in damage_chain['rootSources'])
    if defeat:accounted.add(key(defeat['rootSource']))
    if fixed_battle:accounted.update(key(ref) for ref in fixed_battle['rootSources'])
    if reaction:accounted.update(key(ref) for ref in roots)
    for ref in roots:
        if key(ref) not in accounted:reasons.append('injected-root-semantics-pending')
    if not roots:reasons.append('missing-root-injection')
    profile['issues'].extend({'reason':r} for r in dict.fromkeys(reasons))
    profile.update(extra,level=level,subSkillId=level_rows[0]['subSkillId'] if len(level_rows)==1 else None,
        overrides=overrides,initialElementSources=roots,controlSource=control['source'] if control else None,
        sourceWarnings=[{'source':o['source'],'issues':o['data']['issues']} for o in elements if o['data']['issues']],
        sourceBranches=compiler.describe_branches(elements,programs,roots))
    if configuration_fallback:profile['configurationFallback']=configuration_fallback
    profile['supported']=profile['supported'] and not reasons
    if any(b.get('policy')=='source-empty-kibo-card-mask-reference' for b in root_branches):profile['rootInjectionBranches']=root_branches
    if args.discover_skill_properties or args.discover_native_team_effects:
        definitions=[d for d in tables['skill'] if d['id']==skill_id]
        discover_events=args.discover_native_team_effects and not any(row['overrideDuration'] for row in used_overrides)
        level_source=native_level_source(definitions,None)
        direct_source=native_level_source(definitions,level_rows[0] if args.native_tables and control and len(level_rows)==1 else None)
        initial=native_initial_properties(elements,roots,profile,direct_source,skill_id) if discover_events else None
        healing=native_after_heal_effects(elements,roots,profile,definitions) if discover_events else None
        switching=native_switch_properties(elements,roots,profile,definitions) if discover_events else None
        acquired=native_owner_event_properties(elements,roots,profile,level_source,(10,)) if discover_events else None
        critical=native_owner_event_properties(elements,roots,profile,level_source,(25,)) if discover_events else None
        damage=native_owner_event_properties(elements,roots,profile,direct_source,(1,2)) if discover_events else None
        target_break=timed_enemy_break_program(elements,roots,profile,direct_source) if discover_events else None
        independent=tuple(p for p in (damage,accumulated if discover_events else None) if p)
        program,reason=native_skill_properties(elements,roots,profile,direct_source,independent)
        if discover_events and not program and not damage and len(roots)==2 and len(profile['rules'])==2:
            timers=[r['source'] for r in profile['rules'] if r['triggerKind']=='timer-attempt']
            timer=timed_effect_root(elements,timers,skill_id,local_property_counts=True)
            if timer:
                skill_properties,_=native_skill_properties(elements,roots,profile,direct_source,(*independent,timer))
                if skill_properties and {key(s) for s in timer['propertyLayerSources']}<={key(s) for s in skill_properties['elementSources']}:
                    program=skill_properties
                    profile['nativeTimedProperty']=timer
        if initial:profile['nativeInitialProperties']=initial
        elif program:profile['nativeSkillProperties']=program
        elif healing:profile['nativeAfterHealEffects']=healing
        elif switching:profile['nativeSwitchProperties']=switching
        elif acquired:profile['nativeAfterGetEffects']=acquired
        elif critical:profile['nativeCriticalProperties']=critical
        elif target_break:profile['nativeTimedTargetBreak']=target_break
        else:profile['skillPropertyDiscoveryIssue']=reason
        if damage:profile['nativeDamageProperties']=damage
    if args.discover_fixed_boss_effects:
        if fixed_scene:profile['nativeFixedSceneEffects']=fixed_scene
        else:profile['skillPropertyDiscoveryIssue']='fixed-boss-projection-not-proven'
    elif public_intake and fixed_scene:
        profile['nativeFixedSceneEffects']=fixed_scene
    return profile

def compile_selected_profile(skill_id,level,extra):
    if not discover:
        return compile_profile(skill_id,level,extra)
    try:
        return compile_profile(skill_id,level,extra)
    except (KeyError,ValueError) as error:
        # One incomplete graph must not prevent discovery of unrelated skills.
        return {**extra,'skillId':skill_id,'level':level,'supported':False,
            'skillPropertyDiscoveryIssue':'source-graph-unbound','issues':[{'reason':str(error)}]}


def discoverable_team_programs(profile):
    programs=[profile[k] for k in ('nativeInitialProperties','nativeSkillProperties','nativeAfterHealEffects','nativeSwitchProperties',
        'nativeCriticalProperties','nativeDamageProperties','nativeTimedTargetBreak') if profile.get(k)]
    after_get=profile.get('nativeAfterGetEffects')
    if after_get and after_get['policy']=='source-after-element-get-property-reference':programs.append(after_get)
    if args.discover_native_team_effects and not any(row['overrideDuration'] for row in profile.get('overrides',[])):
        # The expression compiler already recognizes these closed graphs by
        # their native events/targets/payloads. No entry allowlist is needed.
        if profile.get('nativeOwnedBuff'):programs.append(profile['nativeOwnedBuff'])
        if after_get and after_get['policy']=='source-after-element-get-sp-reference':programs.append(after_get)
    return programs


def team_root_shape_coverage(profiles, accepted):
    """Group next work by source mechanics, not item IDs or grade values."""
    profile_key=lambda p:(p.get('setId'),p.get('entryRowId'),p['skillId'],p['level'])
    matched={profile_key(p):{key(ref) for program in discoverable_team_programs(p)
        for ref in (program['rootSources'] if 'rootSources' in program else [program['rootSource']])}
        for p in accepted}
    families={}
    for profile in profiles:
        recognized=matched.get(profile_key(profile),set())
        for ref in profile.get('initialElementSources',[]):
            node=objects.get(key(ref))
            if not node:continue
            f=node['data']['fields'];mode=f.get('triggerType',{}).get('rawValue')
            effects=[]
            for phase in ('triggerEffectList','zeroEffectList','finishEffectList'):
                for entry in f.get(phase,[]):
                    e=entry['fields'];child_ref=e.get('targetElementUID');child=objects.get(key(child_ref)) if child_ref and not child_ref.get('null') else None
                    effects.append([phase,e['targetType']['rawValue'],e['effectType']['rawValue'],child['source']['type'] if child else None])
            shape={'rootType':node['source']['type'],'triggerType':mode,
                'eventType':f.get('triggerParam1') if mode==1 else None,
                'registrationTargetType':f.get('triggerTargetType',{}).get('rawValue'),
                'conditionTypes':sorted({entry['fields']['conditionParam1'] for entry in f.get('triggerConditionList',[])}),
                'effectShapes':effects}
            family=families.setdefault(json.dumps(shape,sort_keys=True),{**shape,'sourceRootIds':set(),
                'observedLevelBindings':0,'discoveredLevelBindings':0})
            family['sourceRootIds'].add(f['elementConfigId'])
            family['observedLevelBindings']+=1
            family['discoveredLevelBindings']+=int(key(ref) in recognized)
    return [{**family,'sourceRootIds':sorted(family['sourceRootIds'])} for _,family in sorted(families.items())]


covered_levels={(r['skillId'],r['level']) for r in tables['skill_level'] if r['subSkillId'] in controls} if discover else set()
if discover:
    selected={r['skillEntryId'] for r in tables['skill_entry'] if (r['skillId'],r['skillLv']) in covered_levels}
    if public_intake:
        selected.update(row['skillId'] for row in tables['accessory_skillEntry'])
        selected.update(row['skillId'] for row in tables['soulessence_grade'])
sets=[]
for row in (tables['accessory_set'] if not selected or args.include_sets or discover else []):
    for token in row['skill'].split('|'):
        pieces,skill_id=map(int,token.split('#'))
        if pieces==4 and (not discover or (skill_id,1) in covered_levels):
            sets.append(compile_selected_profile(skill_id,1,{'setId':row['id'],'pieces':pieces}))
entries=[]
for row in tables['skill_entry']:
    if selected and row['skillEntryId'] not in selected:continue
    if row['skillId'] or row['subSkillId']:
        profile=compile_selected_profile(row['skillId'],row['skillLv'],{'skillEntryId':row['skillEntryId'],'entryRowId':row['Id'],'skillType':row['skillType']})
        if row['subSkillId']:
            profile['issues'].append({'reason':'entry-direct-subskill-binding'});profile['supported']=False
            if discover:
                profile['skillPropertyDiscoveryIssue']='entry-direct-subskill-binding'
                profile.pop('nativeFixedSceneEffects',None)
        entries.append(profile)
if not public_intake and selected and {row['skillEntryId'] for row in entries}!=selected:raise ValueError('selected entry source missing')
discovery={}
if discover:
    # An entry is usable only as a complete set of owned level rows.
    accepted=lambda p:bool(p.get('nativeFixedSceneEffects')) if args.discover_fixed_boss_effects else p['supported'] and bool(discoverable_team_programs(p))
    rejected_entries={p['skillEntryId'] for p in entries if not accepted(p)}
    rejected=[{**{k:p[k] for k in ('setId','skillEntryId','skillId','level','skillPropertyDiscoveryIssue') if k in p},
        **({'sourceIssues':list(dict.fromkeys(i['reason'] for i in p['issues']))} if p['issues'] else {})}
        for p in sets+entries if not accepted(p)]
    all_profiles=sets+entries
    if not public_intake:
        entries=[p for p in entries if p['skillEntryId'] not in rejected_entries]
        sets=[p for p in sets if accepted(p)]
    selected={p['skillEntryId'] for p in entries}
    discovery={'selectionPolicy':'discover-fixed-boss-effects' if args.discover_fixed_boss_effects else
        'discover-native-team-effects' if args.discover_native_team_effects else 'discover-native-skill-properties',
        'scannedControlCount':len(controls),'rejectedSkillPropertyProfiles':rejected}
    if args.discover_native_team_effects:
        discovery['teamRootShapeCoverage']=team_root_shape_coverage(all_profiles,sets+entries)
out=args.out or base/'loadout-effect-profiles-2302423.json'
out.write_text(json.dumps({'kind':'cn-equipment-event-effects','build':mechanics_build,'dataBuild':source['dataBuild'],
    'sourceSnapshotId':source['sourceSnapshotId'],'sets':sets,'gradeSkills':entries,
    **({'expressionSource':str(args.source),'selectedEntries':sorted(selected)} if args.source else {}),
    **discovery,
    'scope':'Current source expression profiles; automatic native event bindings and server initialization not accepted',
    'runtimeReadyWithoutEvents':False},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'output':str(out),'sets':len(sets),'compiledSets':sum(p['supported'] for p in sets),
    'entries':len(entries),'compiledEntries':sum(p['supported'] for p in entries),
    'xiaoyuSouls':[{'skillEntryId':p['skillEntryId'],'level':p['level'],'compiled':p['supported'],'issues':p['issues']} for p in entries if p['skillEntryId'] in (1900570,1900580)]}))
