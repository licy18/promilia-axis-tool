"""将已解析的全角色来源整理成按角色加载的工作台缓存。"""
import argparse
import importlib.util
import gzip
import json
import sys
from pathlib import Path
from client.hero_bundle import supplement_vectors,collect_native_program_element_keys
from client.native_layer_dependencies import collect_layer_dependency_closure


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(path,value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')


def complete_program_element_sources(payload, sources):
    existing={node.get('key',node['source']['assetPath']+'|'+str(node['source']['localId'])):node for node in payload['objects']}
    registry=dict(existing)
    for node in sources:
        key=node['source']['assetPath']+'|'+str(node['source']['localId'])
        if key in registry and registry[key]['data']!=node['data']:raise ValueError('当前程序元素来源与已有对象冲突')
        registry.setdefault(key,{**node,'key':key})
    # Grade definitions are available even when their initial elements are not
    # active. Formula operands need that definition without enabling the grade.
    for node in payload.get('gradeSource',{}).get('objects',[]):
        key=node['source']['assetPath']+'|'+str(node['source']['localId'])
        registry.setdefault(key,{**node,'key':key})
    keys,refs=collect_native_program_element_keys(existing,registry)
    missing=sorted(keys-registry.keys())
    if missing:raise ValueError('程序GetElement闭包缺少实际来源：'+','.join(missing))
    elements={}
    for node in registry.values():
        element_id=node.get('data',{}).get('fields',{}).get('elementConfigId')
        if type(element_id) is int:elements.setdefault(element_id,[]).append(node)
    roots=[registry[key] for key in sorted({ref['targetKey'] for ref in refs})]
    layers=collect_layer_dependency_closure([],roots,payload.get('formulas',[]),elements,registry)
    if layers['issues']:raise ValueError('程序GetElement公式依赖缺少实际来源：'+json.dumps(layers['issues'],ensure_ascii=False))
    for node in layers['objects']:
        registry.setdefault(node['key'],node);keys.add(node['key'])
    added=sorted(keys-existing.keys())
    payload['objects'].extend(registry[key] for key in added)
    return {'added':added,'references':refs,'layerQueries':layers['queries']}


def supplement_program_element_cache(args):
    roster=read(args.roster);source=read(args.supplement_program_elements)
    if source['sourceSnapshotId']!=roster['sourceSnapshotId']:raise ValueError('程序元素与当前目录来源不一致')
    selected={int(v) for v in args.characters.split(',')} if args.characters else {h['characterId'] for h in roster['characters']}
    if not selected<={h['characterId'] for h in roster['characters']}:raise ValueError('指定角色不属于当前目录')
    records=[]
    for hero in roster['characters']:
        if hero['characterId'] not in selected:continue
        target=args.out/f'cnCharacterSource_{hero["characterId"]}.json';payload=read(target)
        if payload['sourceSnapshotId']!=roster['sourceSnapshotId']:raise ValueError('角色缓存与当前来源不一致')
        summary=complete_program_element_sources(payload,source['rows'])
        if summary['added']:write(target,payload)
        records.append({'characterId':hero['characterId'],**summary})
    report={'sourceSnapshotId':roster['sourceSnapshotId'],'records':records,'scope':'只补程序整数GetElement及其UID闭包，不认证运行时或完整角色'}
    write(args.report,report);print(json.dumps(report,ensure_ascii=False))


def complete_summon_skill_tables(payload, native_tables):
    """增量补召唤时也保留实际SkillInfo；不从拥有者动作推测召唤物标签。"""
    source=payload.get('summonSource') or {}
    skill_ids={row['skillId'] for field in ('skills','controls') for row in source.get(field,[])}
    added={}
    for name in ('skill','skill_level','skillsub_logic'):
        target=payload['sourceTables'][name]
        identity=(lambda row:(row['skillId'],row['level'])) if name=='skill_level' else \
                 (lambda row:row['id']) if name=='skill' else (lambda row:row['skillId'])
        known={}
        for row in target:known.setdefault(identity(row),[]).append(row)
        additions=[]
        for row in native_tables[name]:
            if row.get('skillId',row.get('id')) not in skill_ids:continue
            key=identity(row)
            if key in known:
                if len(known[key])!=1 or known[key][0]!=row:
                    raise ValueError(f'召唤技能来源缺少唯一一致行：{name}/{key}')
                continue
            copied=dict(row);target.append(copied);known[key]=[copied];additions.append(key)
        added[name]=additions
    present={row['skillId'] for row in payload['sourceTables']['skillsub_logic']}
    return {'skillIds':sorted(skill_ids),'added':added,'missingSkillInfoIds':sorted(skill_ids-present)}


def complete_summon_skill_cache(args):
    roster=read(args.roster)
    selected={int(value) for value in args.characters.split(',')} if args.characters else None
    if selected is not None and (not selected or not selected<={hero['characterId'] for hero in roster['characters']}):
        raise ValueError('指定角色不属于当前可玩目录')
    native_tables={name:read(args.tables/(name+'.json'))['rows'] for name in ('skill','skill_level','skillsub_logic')}
    records=[]
    for hero in roster['characters']:
        if selected is not None and hero['characterId'] not in selected:continue
        target=args.out/f'cnCharacterSource_{hero["characterId"]}.json';payload=read(target)
        if payload['sourceSnapshotId']!=roster['sourceSnapshotId'] or payload['bundle']['hero']['id']!=hero['characterId']:
            raise ValueError('角色缓存、目录与当前来源不一致')
        summary=complete_summon_skill_tables(payload,native_tables)
        changed=any(summary['added'].values())
        if changed:write(target,payload)
        records.append({'characterId':hero['characterId'],'changed':changed,**summary})
    report={'sourceSnapshotId':roster['sourceSnapshotId'],'tables':args.tables.as_posix(),'records':records,
            'scope':'仅补现有召唤闭包的原生技能表，不认证运行时或全角色'}
    write(args.report,report);print(json.dumps(report,ensure_ascii=False))


def build_action_presentations(hero,bundle,logic_rows):
    """复用同角色公开动作的标准类型，严格按原生标签签名匹配备份动作。"""
    rows={row['skillId']:row for row in logic_rows}
    def signature(control_id):
        return tuple(sorted(set(str(rows.get(control_id,{}).get('skillTag','')).split('|'))-{'','-1'}))
    public={action['skillId']:action for action in hero['actions']}
    by_signature={}
    for action in hero['actions']:
        key=signature(action.get('controlId',action['skillId']))
        if key:by_signature.setdefault(key,[]).append(action)
    result={}
    for skill in bundle['skills']:
        controls={level['controlId'] for level in skill['levels'] if level.get('controlId') is not None}
        key=signature(next(iter(controls))) if len(controls)==1 else ()
        matches=by_signature.get(key,[])
        if skill['skillId'] in public:action=public[skill['skillId']]
        elif len({action['actionKind'] for action in matches})==1:action=matches[0]
        else:continue
        definition=skill.get('levelResolution',{}).get('sourceRow',{})
        result[str(skill['skillId'])]={'sourceSkillId':skill['skillId'],'actionKind':action['actionKind'],
            'standardName':action['standardName'],'name':skill['levels'][0].get('text',{}).get('skillName',{}).get('text') or action['name'],
            'icon':action.get('icon') or definition.get('icon'),'nativeTags':list(key),
            'matchedPublicSkillId':action['skillId'],'basis':'same-source-skill-tag-signature'}
    return result


def normal_chain(hero,bundle,programs,source,objects=None,logic_rows=None):
    controls={skill['skillId']:{row['controlId'] for row in skill['levels'] if row['sourceRow']['level']==1} for skill in bundle['skills']}
    by_control={}
    for program in programs['programs']:by_control.setdefault(program['controlId'],[]).append(program)
    def normal_target(instruction):
        if instruction['behaviorType']!='ConfigEventBridgeBehaviorData':return None
        fields=instruction['fields'];bridge=fields.get('bridge',{}).get('rawValue')
        skill=fields.get('skillId');index=fields.get('skillIndex')
        if not (isinstance(skill,int) and skill>0 and isinstance(index,int) and index>=0):return None
        if bridge==0:return (skill,index)
        if bridge==3 and fields.get('interruptBehavior',{}).get('rawValue')==1 and fields.get('allowAttack') is True:
            # Same current-client zero-vector branch as the stationary runtime.
            if fields.get('baseOnInput'):return (skill,4) if fields.get('inputToIndex') else (skill+4,0)
            return (skill,index)
        return None
    nodes={}
    for skill_id,ids in controls.items():
        if len(ids)!=1:continue
        for program in by_control.get(next(iter(ids)),[]):
            key=(skill_id,program['formIndex'])
            nodes[key]=[target for i in program['instructions'] if (target:=normal_target(i)) is not None]
    entry=bundle['hero']['attackSkill'];roots=[key for key in nodes if key[0]==entry]
    missing=set();depths={}
    def walk(key,seen,depth,record=False):
        if key in seen:return depth-1
        if key not in nodes:missing.add(key);return depth-1
        if record:depths.setdefault(key[0],set()).add(depth)
        return max([depth]+[walk(target,seen|{key},depth+1,record) for target in nodes[key]])
    maximum=max((walk(key,set(),1) for key in roots),default=1)
    if (entry,0) in nodes:walk((entry,0),set(),1,True)
    by_key={object['key']:object for object in (objects or [])}
    reachable=set()
    def visit(key):
        if key in reachable or key not in nodes:return
        reachable.add(key)
        for target in nodes[key]:visit(target)
    for key in roots:visit(key)
    repeat_counters=[];budgets={}
    for skill_id,form in reachable:
        for program in by_control.get(next(iter(controls[skill_id])),[]):
            if program['formIndex']!=form:continue
            for instruction in program['instructions']:
                for ref in instruction.get('ownElements',[]):
                    element=by_key.get(ref.get('sourceKey'))
                    field=element['data']['fields'] if element else {}
                    if not (element and element['source']['type']=='ConfigTImmuneElementParams' and
                        field.get('immuneType',{}).get('rawValue')==1 and field.get('elementImmuneType',{}).get('rawValue')==1 and
                        field.get('immuneLayerType',{}).get('rawValue')==0 and field.get('destroySelf',0)>0):continue
                    for target in field.get('elementDataList',[]):
                        child=by_key.get(f'{target.get("assetPath")}|{target.get("localId")}')
                        cf=child['data']['fields'] if child else {}
                        if not (child and child['source']['type']=='ConfigTBuffElementParams' and cf.get('combineType',{}).get('rawValue')==4 and
                            cf.get('time')==-1 and cf.get('frequency')==0 and isinstance(cf.get('combineNumber'),int) and cf['combineNumber']>0):continue
                        record={'elementId':cf['elementConfigId'],'capacity':cf['combineNumber'],'consumeCount':field['destroySelf'],
                            'sourceKey':child['key'],'dispelSourceKey':element['key']}
                        if record not in repeat_counters:repeat_counters.append(record)
                        budgets[element['key']]=max(budgets.get(element['key'],0),cf['combineNumber'])
    repeat_counters.sort(key=lambda record:(record['elementId'],record['sourceKey'],record['dispelSourceKey']))
    normal_controls={row['skillId'] for row in (logic_rows or []) if row.get('skillLogicType')==0 and '1' in str(row.get('skillTag','')).split('|')}
    normal_ids=sorted(skill_id for skill_id,ids in controls.items() if len(ids)==1 and next(iter(ids)) in normal_controls and next(iter(ids)) in by_control)
    # First-passive BeforeSkill consumers can own a resource loop without a
    # direct dispel instruction in the normal control. Never scan passive two.
    passive_id=hero.get('skillSystem',[None]*5)[4]
    passive_controls=controls.get(passive_id,set())
    trigger_keys={ref.get('sourceKey') for control in passive_controls for program in by_control.get(control,[])
        for instruction in program['instructions'] for ref in instruction.get('ownElements',[])}
    for key in trigger_keys:
        trigger=by_key.get(key);tf=trigger['data']['fields'] if trigger else {}
        conditions=tf.get('triggerConditionList',[])
        if not (trigger and trigger['source']['type']=='ConfigTTriggerElementParams' and tf.get('triggerParam1')==5 and
            len(conditions)==1 and conditions[0]['fields'].get('conditionParam1')==5 and
            conditions[0]['fields'].get('conditionParam2') in normal_ids):continue
        consumer=conditions[0]['fields']['conditionParam2']
        for effect in tf.get('triggerEffectList',[]):
            ef=effect['fields'];ref=ef.get('targetElementUID',{})
            element=by_key.get(f'{ref.get("assetPath")}|{ref.get("localId")}');field=element['data']['fields'] if element else {}
            if not (element and ef.get('effectType',{}).get('rawValue')==0 and ef.get('targetType',{}).get('rawValue')==0 and
                field.get('immuneType',{}).get('rawValue')==1 and field.get('elementImmuneType',{}).get('rawValue')==1 and
                field.get('immuneLayerType',{}).get('rawValue')==0 and field.get('destroySelf',0)>0):continue
            for target in field.get('elementDataList',[]):
                child=by_key.get(f'{target.get("assetPath")}|{target.get("localId")}');cf=child['data']['fields'] if child else {}
                if not (child and child['source']['type']=='ConfigTBuffElementParams' and cf.get('combineType',{}).get('rawValue')==4 and
                    (cf.get('time')==-1 or cf.get('time',0)>0) and cf.get('frequency')==0 and cf.get('combineNumber',0)>0):continue
                record={'elementId':cf['elementConfigId'],'capacity':cf['combineNumber'],'consumeCount':field['destroySelf'],
                    'sourceKey':child['key'],'dispelSourceKey':element['key'],'beforeSkillTriggerId':tf['elementConfigId'],'consumerSkillIds':[consumer]}
                if record not in repeat_counters:repeat_counters.append(record)
                budgets[element['key']]=max(budgets.get(element['key'],0),cf['combineNumber'])
    return {'entrySkillId':entry,'maxInputs':maximum+sum(budgets.values()),'repeatCounters':repeat_counters,
        'normalSkillIds':normal_ids,
        'sequenceBySkill':{str(skill):next(iter(values)) for skill,values in depths.items() if len(values)==1},
        'missingTargets':[{'skillId':skill,'formIndex':form} for skill,form in sorted(missing)],
        'evidence':(source/'action-programs.json').as_posix(),
        'status':'source-graph-only','runtimeValidated':False}


def attach_shared_consume_stacks(payloads):
    """消费包查询玩家公共库存，即使本角色没有获取该印记，也需保留同一源对象。"""
    common_ids={150,250,350,450,550,650,750,850,950}
    shared={obj['data']['fields']['elementConfigId']:obj for payload in payloads for obj in payload['objects']
        if obj['source']['type']=='ConfigTStackElementParams' and obj['data']['fields']['elementConfigId'] in common_ids
        and obj['source']['assetPath']==f"Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{obj['data']['fields']['elementConfigId']}.asset"
        and obj['source']['localId']=='0'}
    for payload in payloads:
        known={obj['data']['fields'].get('elementConfigId') for obj in payload['objects']
            if obj['source']['assetPath']==f"Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{obj['data']['fields'].get('elementConfigId')}.asset"
            and obj['source']['localId']=='0'}
        needed={element_id for obj in payload['objects'] if obj['source']['type']=='ConfigTConsumePackElementParams'
            for element_id in obj['data']['fields']['elementArr'] if element_id in common_ids}
        for element_id in sorted(needed-known):
            obj=shared[element_id]
            if obj['source']['assetPath']!=f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{element_id}.asset' or obj['source']['localId']!='0':
                raise ValueError('共享印记源路径不匹配')
            payload['objects'].append(obj)


def supplement_summon_cache(args):
    """只更新明确角色的完整召唤闭包；保留当前缓存的其它来源和配置。"""
    source=read(args.supplement_summon)
    hero_id=int(source['ownerKey'].split(':')[1]);target=args.out/f'cnCharacterSource_{hero_id}.json'
    payload=read(target)
    if source['sourceSnapshotId']!=payload['sourceSnapshotId'] or source['ownerKey']!=payload['bundle']['ownerKey'] or source['build']!=payload['bundle']['build']:
        raise ValueError('召唤补源与当前角色缓存的版本或拥有者不一致')
    def contains(old,new):
        if isinstance(old,dict):return isinstance(new,dict) and all(k in new and contains(v,new[k]) for k,v in old.items() if k not in ['issues','summary','scope'])
        if isinstance(old,list):return isinstance(new,list) and all(any(contains(v,n) for n in new) for v in old)
        return old==new
    previous=payload.get('summonSource')
    if previous:
        for field in ['items','skills','controls','programs','objects']:
            if not contains(previous[field],source[field]):raise ValueError(f'召唤补源移除或改变已有{field}，请先复核完整来源')
    item_ids={item['id'] for item in source['items']}
    for enemy in source.get('enemySources',{}).values():
        if enemy.get('nativeEntityKind')!='enemy' or enemy.get('sourceSnapshotId')!=source['sourceSnapshotId'] or enemy.get('build')!=source['build']:
            raise ValueError('Enemy召唤补源必须保留当前来源及真实实体类型')
        item_ids.add(enemy['enemy']['id'])
    actor_summons=[node for node in payload['objects'] if node['source']['type']=='ConfigSummonBehaviorData' and
        node['data']['fields'].get('summonUnitId') in item_ids]
    if actor_summons:
        spec=importlib.util.spec_from_file_location('supplement_actor_summon_vectors',Path('scripts/client-hero-bullets.py'))
        module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        reader=module.create_context(Path('work/cb3-cn-0306'),args.schema)['reader']
        for node in actor_summons:supplement_vectors(node['data'],reader)
        by_key={node['key']:node for node in actor_summons}
        for program in payload['programs']['programs']:
            for instruction in program['instructions']:
                if instruction['sourceKey'] in by_key:instruction['fields']=by_key[instruction['sourceKey']]['data']['fields']
    payload['summonSource']=source
    native_tables={name:read(args.tables/(name+'.json'))['rows'] for name in ('skill','skill_level','skillsub_logic')}
    complete_summon_skill_tables(payload,native_tables)
    if source.get('bulletGraph'):
        graph=payload['bulletGraph'];extra=source['bulletGraph']
        if graph['ownerKey']!=extra['ownerKey'] or graph['build']!=extra['build']:raise ValueError('Item弹体与当前角色图不一致')
        for field,identity in [('bullets',lambda row:row['bulletId']),('elementSources',lambda row:row.get('key') or row['source']['assetPath']+'|'+str(row['source']['localId']))]:
            known={identity(row):row for row in graph[field]}
            for row in extra[field]:
                key=identity(row)
                if key in known and not contains(known[key],row):raise ValueError('Item弹体补源改变已有角色弹体或效果')
                known[key]=row
            graph[field]=list(known.values())
        for key,refs in extra.get('seeds',{}).items():graph.setdefault('seeds',{}).setdefault(key,[]).extend(ref for ref in refs if ref not in graph['seeds'].get(key,[]))
    write(target,payload)
    report={'characterId':hero_id,'sourceSnapshotId':source['sourceSnapshotId'],'path':target.as_posix(),
        'items':len(source['items']),'existingCharacterFieldsPreserved':True,'runtimeAccepted':False}
    write(args.report,report);print(json.dumps(report,ensure_ascii=False))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,default=Path('work/cn-all-characters/source-with-native-layers'))
    parser.add_argument('--out',type=Path,default=Path('src/data/generated/cn-character-sources'))
    parser.add_argument('--roster',type=Path,default=Path('work/cn-all-characters/roster.json'))
    parser.add_argument('--roster-out',type=Path,default=Path('src/data/cnPlayablePlanningRoster.json'))
    parser.add_argument('--report',type=Path,default=Path('work/cn-all-characters/runtime-data-build.json'))
    parser.add_argument('--schema',type=Path,default=Path('work/cn-all-characters/misa-summon/object-schema-current-supplement.json'))
    parser.add_argument('--tables',type=Path,default=Path('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable'))
    parser.add_argument('--supplement-summon',type=Path,help='将该完整召唤来源补入对应的现有角色缓存，不重新覆盖其它角色')
    parser.add_argument('--supplement-program-elements',type=Path,help='增量补程序GetElement整数依赖，保留其它角色与字段')
    parser.add_argument('--complete-summon-skill-tables',action='store_true',help='仅补现有召唤来源缺少的实际技能表')
    parser.add_argument('--characters',help='仅补指定角色ID，逗号分隔')
    args=parser.parse_args()
    if args.supplement_program_elements:
        if args.complete_summon_skill_tables or args.supplement_summon:raise ValueError('程序元素与其它增量入口需分别执行')
        supplement_program_element_cache(args);return
    if args.complete_summon_skill_tables:
        if args.supplement_summon:raise ValueError('补技能表与替换召唤来源需分别执行')
        complete_summon_skill_cache(args);return
    if args.supplement_summon:
        supplement_summon_cache(args);return
    roster=read(args.roster)
    roster['rulesetId']='cn-pc-0.3.0.6';roster['defaultCharacterId']=101010
    source_tables={name:read(args.tables/(name+'.json'))['rows']
        for name in ('skill','skill_level','skillsub_logic','skillsub_ele_value','battle_info')}
    cooldown_game=[row for row in read(Path('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/game.json'))['rows']
        if row['title']=='SKILL_MIN_CD_PER']
    if len(cooldown_game)!=1:raise ValueError('当前技能最小冷却比例来源缺失或不唯一')
    formulas=[dict(row['nativeProgram'],build=roster['mechanicsBuild'])
        for row in read(Path('work/cb3-cn-0306/source-contracts-2160028-v5/formulas.json')) if row.get('nativeProgramReady')]
    characters=[];loaded={};behavior_reader=None
    for hero in roster['characters']:
        source=args.source/f'hero-{hero["characterId"]}'
        bundle=read(source/'intake.json');programs=read(source/'action-programs.json');bullets=read(source/'bullet-graph.json')
        if bundle['sourceSnapshotId']!=roster['sourceSnapshotId'] or bundle['hero']['id']!=hero['characterId']:
            raise ValueError('角色缓存来源或身份不匹配')
        slots=[]
        for index,skill_id in enumerate(hero['skillSystem'][:4]):
            skill=next((skill for skill in bundle['skills'] if skill['skillId']==skill_id),None)
            if not skill:raise ValueError('角色技能系统缺少等级来源')
            action=next((action for action in hero['actions'] if action['skillId']==skill_id),None)
            slots.append({'skillId':skill_id,'systemIndex':index,'label':action['standardName'] if action else '反击技',
                'name':skill['levels'][0]['text']['skillName']['text'],
                'levels':[{'level':r['sourceRow']['level'],'sourceRowId':r['sourceRow']['id'],'heroLevel':r['sourceRow']['heroLevel'],'heroRank':r['sourceRow']['heroRank']}
                    for r in skill['levels']], 'source':f'hero[{hero["characterId"]}].skillSystem[{index}]'})
        with gzip.open(source/'objects.jsonl.gz','rt',encoding='utf-8') as stream:objects=list(map(json.loads,stream))
        behavior_nodes=[node for node in objects if node['source']['type']=='ConfigSummonBehaviorData']
        field_nodes=[*behavior_nodes,*[node for node in objects if node['source']['type']=='ConfigTAccumulatedConsumeElementParams']]
        if field_nodes:
            if behavior_reader is None:
                spec=importlib.util.spec_from_file_location('runtime_behavior_vectors',Path('scripts/client-hero-bullets.py'))
                module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
                behavior_reader=module.create_context(Path('work/cb3-cn-0306'),args.schema)['reader']
            for node in field_nodes:supplement_vectors(node['data'],behavior_reader)
            by_key={node['key']:node for node in behavior_nodes}
            for program in programs['programs']:
                for instruction in program['instructions']:
                    node=by_key.get(instruction['sourceKey'])
                    if node:
                        instruction['fields']=node['data']['fields']
                        instruction['unresolvedFields']=node['data'].get('issues',[])
        hero={**hero,'normalChain':normal_chain(hero,bundle,programs,source,objects,source_tables['skillsub_logic']),'skillLevelSlots':slots};characters.append(hero)
        ids={skill['skillId'] for skill in bundle['skills']};controls={control['skillId'] for control in bundle['controls']}
        tables={name:[row for row in rows if row.get('skillId',row.get('id')) in ids|controls] for name,rows in source_tables.items()}
        parameter_ids={obj['data']['fields'].get('elementConfigId') for obj in objects}
        tables['skillsub_ele_value']=[row for row in source_tables['skillsub_ele_value'] if row['elementId'] in parameter_ids]
        tables['skillsub_ele_valueScope']='all-source-elements'
        tables['battle_info']=[row for row in source_tables['battle_info'] if 51<=row['attrVal']<=70]
        tables['cooldown_game']=cooldown_game
        loaded[hero['characterId']]={'bundle':bundle,'programs':programs,'objects':objects,'bulletGraph':bullets,'sourceTables':tables,
            'actionPresentations':build_action_presentations(hero,bundle,tables['skillsub_logic'])}
        if (source/'layer-query-dependencies.json').is_file():
            dependencies=read(source/'layer-query-dependencies.json')
            if dependencies.get('runtimeQueries'):
                catalog=dependencies['runtimeCatalog']
                loaded[hero['characterId']]['runtimeElementDependencies']={
                    'kind':'source-special-runtime-element-catalog','build':bundle['build'],'sourceSnapshotId':roster['sourceSnapshotId'],
                    'resonanceElementIds':catalog['8']['elementIds'],'randomStackElementIds':catalog['9']['elementIds'][:-1],
                    'randomDispelElementId':407,'sourceFiles':list(dependencies['runtimeCatalogSource'].values()),
                    'queries':dependencies['runtimeQueries'],'runtimeAccepted':False}
        if (source/'summon-source.json').is_file():
            summon_source=read(source/'summon-source.json')
            if summon_source['sourceSnapshotId']!=roster['sourceSnapshotId'] or summon_source['ownerKey']!=bundle['ownerKey']:
                raise ValueError('召唤物缓存来源或角色不匹配')
            loaded[hero['characterId']]['summonSource']=summon_source
            parameter_ids.update(obj['data']['fields'].get('elementConfigId') for obj in summon_source['objects'])
            item_ids={row['skillId'] for row in summon_source['skills']}|{row['skillId'] for row in summon_source['controls']}
            for name in ['skill','skill_level','skillsub_logic']:
                tables[name]=[row for row in source_tables[name] if row.get('skillId',row.get('id')) in ids|controls|item_ids]
            tables['skillsub_ele_value']=[row for row in source_tables['skillsub_ele_value'] if row['elementId'] in parameter_ids]
        if (source/'grade-source.json').is_file():
            grade_source=read(source/'grade-source.json')
            if grade_source['sourceSnapshotId']!=roster['sourceSnapshotId'] or grade_source['ownerKey']!=bundle['ownerKey']:
                raise ValueError('定弦缓存来源或角色不匹配')
            loaded[hero['characterId']]['gradeSource']=grade_source
            parameter_ids.update(obj['data']['fields'].get('elementConfigId') for obj in grade_source['objects'])
            tables['skillsub_ele_value']=[row for row in source_tables['skillsub_ele_value'] if row['elementId'] in parameter_ids]
    attach_shared_consume_stacks(list(loaded.values()))
    roster['characters']=characters
    write(args.roster_out,roster)
    records=[]
    for hero in characters:
        subset={**roster,'characters':[hero],'summary':{'characterCount':1,'inputCount':len(hero['actions'])},'fullRosterCharacterCount':len(characters)}
        payload={'schemaVersion':1,'sourceSnapshotId':roster['sourceSnapshotId'],'roster':subset,'formulas':formulas,**loaded[hero['characterId']]}
        path=args.out/f'cnCharacterSource_{hero["characterId"]}.json';write(path,payload)
        records.append({'characterId':hero['characterId'],'name':hero['name'],'path':path.as_posix(),'bytes':path.stat().st_size,
            'normalMaxInputs':hero['normalChain']['maxInputs'],'normalSourceGaps':hero['normalChain']['missingTargets']})
    report={'sourceSnapshotId':roster['sourceSnapshotId'],'characters':len(records),'inputs':roster['summary']['inputCount'],'records':records,
        'runtimeAccepted':False,'scope':'生产加载缓存与语义目录，不代表角色验收'}
    write(args.report,report)
    print(json.dumps({'characters':len(records),'inputs':report['inputs'],'bytes':sum(r['bytes'] for r in records)},ensure_ascii=False))


if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8');main()
