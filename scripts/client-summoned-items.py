"""从角色实际召唤引用、battlefield_item槽和已解码控制生成通用施法召唤物来源。"""
import argparse
import copy
import gzip
import importlib.util
import json
from pathlib import Path

from client.hero_bundle import (compile_hero_bundle, bind_occurrence_forms,
    bind_damage_levels, bind_effective_damage_levels, supplement_vectors)
from client.hero_action_program import compile_action_programs
from client.native_layer_dependencies import collect_layer_dependency_closure


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')


def refs(value):
    if isinstance(value,dict):
        if value.get('assetPath') and value.get('localId') is not None and not value.get('null'):
            yield value['assetPath']+'|'+str(value['localId'])
        for child in value.values():yield from refs(child)
    elif isinstance(value,list):
        for child in value:yield from refs(child)


def summon_skill_entries(selected, source_table):
    entries=[]
    for item in selected:
        for token in item['skillList'].split('|'):
            if not token:continue
            slot,skill=map(int,token.split('#'))
            entries.append({'skillId':skill,'scope':'summoned-instance-only','field':source_table+'.skillList',
                'source':{'table':source_table,'rowId':item['id'],'slot':slot}})
    return entries


def compile_item_skills(name, selected, base, tables, source_table='battlefield_item'):
    """共用原有槽/等级/控制编译链；空槽的实体不会凭文件名获得技能。"""
    owner=copy.deepcopy(read(base/'source-contracts-2160028-v5/owners'/f'{name}.json'))
    owner_skill_ids={entry['skillId'] for entry in owner['entries']}
    owner['entries']=summon_skill_entries(selected,source_table)
    if not owner['entries']:return None,set()
    cultivation=read(base/'native-cultivation.json')
    for key in ['hero_rank','hero_grade','hero_grade_effect','hero_break']:cultivation['tables'][key]=[]
    controls=read(base/'source-contracts-2160028-v5/controls.json')
    bundle=compile_hero_bundle(owner,cultivation,read(base/'skill-text-preview.json'),controls)
    native=base/'native-controls-2160028-v2';files={row['skillId']:row['output'] for row in read(native/'report.json')['records']}
    for control in bundle['controls']:
        control['rootOccurrences']=bind_occurrence_forms(read(native/files[control['skillId']]),control['rootOccurrences'])
    by_control={control['skillId']:control for control in bundle['controls']}
    overrides=read(tables/'skillsub_ele_value.json')['rows']
    # BuildSummonItemData writes the creation skill level into every Item slot,
    # including skills without parentSkill. These are only source candidates;
    # the runtime still selects from the actual executed instance's owned map.
    candidate_levels={row['level'] for row in cultivation['tables']['skill_level'] if row['skillId'] in owner_skill_ids}
    instance_levels={skill['skillId']:candidate_levels for skill in bundle['skills']} if source_table=='battlefield_item' else None
    bind_effective_damage_levels(bundle['skills'],cultivation['tables'],by_control,overrides,instance_levels)
    for skill in bundle['skills']:
        for level in skill['levels']:
            level['damageBindings']=bind_damage_levels(by_control[level['controlId']],skill['skillId'],level['sourceRow']['level'],overrides)
    return bundle,{key for control in bundle['controls'] for key in control['objectKeys']}


def collect_enemy_attribute_source(enemy, unit_property, tables):
    """复用当前已解表，保留Monster模板先建、指定属性再覆盖的来源。"""
    templates=read(tables/'template_value.json')['rows']
    base=[row for row in templates if row['id']==unit_property['baseAttributeId']]
    if len(base)!=1:raise ValueError('Enemy基础属性模板缺失或重复')
    packs=[row for row in read(tables/'enemy_pack.json')['rows'] if row['id']==enemy['id']]
    if len(packs)>1:raise ValueError('EnemyPack来源重复')
    template_id=packs[0].get('templateID',0) if packs else 0
    template_type=template_id or enemy['enemyType'];prefix=(3000+template_type)*1000
    growth=[row for row in templates if prefix<row['id']<prefix+1000]
    if not growth:raise ValueError('Enemy等级属性模板缺失')
    return {'policy':'source-monster-template-then-explicit-inheritance',
      'baseTemplate':base[0],'growthTemplates':growth,'templateType':template_type,
      'enemyPack':packs[0] if packs else None,'enemyPackDefaultRow':not packs,
      'battleInfo':read(tables/'battle_info.json')['rows'],
      'ratioFilter':[1,3,5,201,229,230],
      'sourceMethods':['SummonPropertyCreateFactory.BuildSummonMonsterBattleProperty',
        'FormulaUtility.CalculateAttribute','SummonBehavior.GenerateAttribute','SummonPropertyCreateFactory.SetAllBasePropertyValue']}


def export_recovery_sources(args, root, base, graphs):
    tables=root/'work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable'
    items={row['id']:row for row in read(tables/'battlefield_item.json')['rows'] if row['itemType']==2}
    units={row['id']:row for row in read(tables/'unit.json')['rows']}
    colliders={row['id']:row for row in read(tables/'unit_collider.json')['rows']}
    spec=importlib.util.spec_from_file_location('recovery_source_context',root/'scripts/client-hero-bullets.py')
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    context=module.create_context(base,args.schema)
    records=[]
    for source in sorted(args.source.glob('hero-*')):
        with gzip.open(source/'objects.jsonl.gz','rt',encoding='utf-8') as stream:
            roots=[obj for obj in map(json.loads,stream) if obj['source']['type']=='ConfigTSummonElementParams' and
                obj['data']['fields'].get('summonUnitId') in items]
        if not roots:continue
        intake=read(source/'intake.json')
        if intake['sourceSnapshotId']!=graphs['sourceSnapshotId']:raise ValueError('恢复球角色来源与当前资源不一致')
        selected=[items[id] for id in sorted({obj['data']['fields']['summonUnitId'] for obj in roots})]
        objects={};queue=[];root_keys=[]
        bundle,control_keys=compile_item_skills(source.name,selected,base,tables)
        if control_keys:
            with gzip.open(base/'source-contracts-2160028-v5/objects.jsonl.gz','rt',encoding='utf-8') as stream:
                for obj in map(json.loads,stream):
                    if obj['key'] in control_keys:
                        supplement_vectors(obj,context['reader']);objects[obj['key']]=obj
            if control_keys-objects.keys():raise ValueError('恢复球实际技能控制缺少对象')
        for original in roots:
            obj=copy.deepcopy(original);supplement_vectors(obj,context['reader'])
            if any(obj['data']['fields'][key]!=value for key,value in original['data']['fields'].items()):raise ValueError('补值改变旧字段')
            key=obj.get('key') or obj['source']['assetPath']+'|'+obj['source']['localId'];objects[key]=obj;root_keys.append(key)
        for item in selected:
            parameters=dict(token.split('#',1) for token in item['stringParam'].split('|') if token)
            for token in parameters.get('InjectElements','').split('_'):
                if not token:continue
                path=f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{int(token)}.asset'
                choices=[o for o in context['elements'][int(token)] if o['source']['assetPath']==path and o['source']['localId']=='0']
                if len(choices)!=1:raise ValueError('恢复球注入对象不是唯一来源')
                queue.append(choices[0])
        while queue:
            obj=queue.pop();key=obj['source']['assetPath']+'|'+obj['source']['localId']
            if key in objects:continue
            node=copy.deepcopy(obj);supplement_vectors(node,context['reader']);objects[key]=node
            queue.extend(context['by_key'][ref] for ref in refs(node['data']['fields']) if ref in context['by_key'] and ref not in objects)
        unit=units[intake['hero']['unitId']]
        recovery={'agent':'MiShaRecoverBall','itemType':2,'summonSourceKeys':root_keys,
            'actorUnitSource':{key:unit[key] for key in ['id','model','modelScale','colliderId','characterControl']},
            'actorColliderTableSource':colliders.get(unit['colliderId']),'runtimeMovementCapsuleBound':False,
            'sourceOnly':True,'oldSummonFieldsPreserved':True}
        programs=compile_action_programs(bundle,list(objects.values()))['programs'] if bundle else []
        if bundle and bundle['issues']:raise ValueError(f'{source.name}恢复球技能来源不完整：{bundle["issues"]}')
        payload={'sourceSnapshotId':graphs['sourceSnapshotId'],'build':intake['build'],'ownerKey':intake['ownerKey'],
            'items':selected,'skills':bundle['skills'] if bundle else [],'controls':bundle['controls'] if bundle else [],'programs':programs,'objects':list(objects.values()),'nativeRecovery':recovery,
            'scope':'专用恢复球来源数据；执行能力与整角验收由运行时判断'}
        target=args.out/source.name/'summon-source.json'
        if target.exists():
            previous=read(target)
            if any(previous[key]!=payload[key] for key in ['sourceSnapshotId','build','ownerKey']):raise ValueError('不能混入其它来源召唤缓存')
            previous['items']=[item for item in previous['items'] if item['id'] not in {item['id'] for item in selected}]+selected
            source_key=lambda obj:obj.get('key') or obj['source']['assetPath']+'|'+obj['source']['localId']
            known={source_key(obj):obj for obj in previous['objects']}
            for key,obj in objects.items():
                if key in known and any(obj['data']['fields'].get(field)!=value for field,value in known[key]['data']['fields'].items()):
                    raise ValueError('恢复球补值改变已有来源字段')
                known[key]=obj
            previous['objects']=list(known.values())
            for key,id_key in [('skills','skillId'),('controls','skillId'),('programs','controlId')]:
                identity=lambda obj:(obj[id_key],obj.get('formIndex',0))
                merged={identity(obj):obj for obj in previous[key]};merged.update({identity(obj):obj for obj in payload[key]});previous[key]=list(merged.values())
            previous['nativeRecovery']=recovery;previous['scope']=payload['scope'];payload=previous
        write(target,payload)
        records.append({'ownerKey':payload['ownerKey'],'items':len(selected),'objects':len(objects),'programs':len(programs),'oldSummonFieldsPreserved':True,
            'runtimeIntegrated':False})
    write(args.out/'native-recovery-source-report.json',{'sourceSnapshotId':graphs['sourceSnapshotId'],'records':records,'wholeRosterAccepted':False})
    print(json.dumps({'recoverySources':records},ensure_ascii=False))


def export_coffin_sources(args, root, base, graphs):
    """复用已核对的Item弹体闭包和原生效果解码，补专用Agent生命周期引用。"""
    area=args.coffin_projectiles
    graph=read(area/'bullet-graph.json')
    payload=copy.deepcopy(read(area/'item-skills-with-projectile-damage.json'))
    if graph['sourceSnapshotId']!=graphs['sourceSnapshotId'] or payload['sourceSnapshotId']!=graphs['sourceSnapshotId'] or graph['issues']:
        raise ValueError('专用棺材弹体闭包不是当前完整来源')
    source=args.source/'hero-101014'
    previous=read(source/'summon-source.json')
    if payload['ownerKey']!=previous['ownerKey'] or payload['build']!=previous['build']:
        raise ValueError('不能将其它角色或版本的Item来源混入棺材')
    for old in previous['skills']:
        new=next(skill for skill in payload['skills'] if skill['skillId']==old['skillId'])
        for level in old['effectiveDamageLevels']:
            current=next(row for row in new['effectiveDamageLevels'] if row['effectiveLevel']==level['effectiveLevel'])
            if any(binding not in current['bindings'] for binding in level['bindings']):
                raise ValueError('专用棺材补值改变已有Item伤害绑定')
    spec=importlib.util.spec_from_file_location('coffin_native_effects',root/'scripts/client-hero-bullets.py')
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    context=module.create_context(base,args.schema)
    key=lambda obj:obj.get('key') or obj['source']['assetPath']+'|'+str(obj['source']['localId'])
    nodes={key(obj):copy.deepcopy(obj) for obj in payload['objects']+graph['elementSources']}
    # CurrentCoffinItem: OnBorn / StartDie / PlayUpGradeEffect / LoadHeroGradeConfig.
    required=[480141024,480141025,101014129,101014130,101014137]
    selected={}
    for element_id in required:
        path=f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{element_id}.asset'
        choices=[obj for obj in context['elements'].get(element_id,[]) if obj['source']['assetPath']==path and str(obj['source']['localId'])=='0']
        if len(choices)!=1:raise ValueError(f'专用棺材生命周期元素{element_id}不是唯一当前来源')
        selected[str(element_id)]=key(choices[0]);nodes[key(choices[0])]=copy.deepcopy(choices[0])
    queue=list(nodes.values())
    while queue:
        obj=queue.pop()
        for ref in refs(obj['data']):
            if ref in context['by_key'] and ref not in nodes:
                child=copy.deepcopy(context['by_key'][ref]);nodes[ref]=child;queue.append(child)
    for obj in nodes.values():
        supplement_vectors(obj,context['reader'])
        obj.setdefault('key',key(obj))
        obj.setdefault('references',sorted(set(refs(obj['data']))))
    payload.update(objects=list(nodes.values()),bulletGraph=graph,nativeCoffin={
        'agent':'CoffinItem','itemType':5,'lifecycleElementSources':selected,
        'sourceCode':'work/cn-all-characters/immune/CurrentCoffinItem.cs',
        'resourceCallbackObserved':False,'runtimeIntegrated':False},runtimeIntegrated=False,
        scope='专用棺材槽、弹体、等级与生命周期来源；不代表运行时已接入')
    write(args.out/source.name/'summon-source.json',payload)
    report={'sourceSnapshotId':payload['sourceSnapshotId'],'ownerKey':payload['ownerKey'],'items':len(payload['items']),
        'bullets':len(graph['bullets']),'objects':len(nodes),'lifecycleElements':required,
        'existingDamageBindingsPreserved':True,'runtimeIntegrated':False}
    write(args.out/'native-coffin-source-report.json',report)
    print(json.dumps(report,ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path('work/cn-all-characters/source-with-native-layers'))
    parser.add_argument('--out', type=Path, default=Path('work/cn-all-characters/source-with-native-layers'))
    parser.add_argument('--graphs', type=Path, default=Path('work/cn-all-characters/target-summon/current-summon-graphs.json'))
    parser.add_argument('--schema', type=Path, default=Path('work/cb3-cn-0306/object-schema-v9.json'))
    parser.add_argument('--character-id',type=int,help='只导出该角色实际引用的召唤来源')
    parser.add_argument('--item-id',type=int,action='append',default=[],help='显式选择专用Item，仍按实际表路径绑定对应图，不冒充通用物件')
    parser.add_argument('--recovery-only', action='store_true', help='只生成itemType2专用恢复球来源，不伪造技能槽或施法图')
    parser.add_argument('--coffin-only',action='store_true',help='只补itemType5专用棺材来源，复用已验证的Item弹体闭包')
    parser.add_argument('--coffin-projectiles',type=Path,default=Path('work/cn-all-characters/immune/lan-item-projectile-probe'))
    args = parser.parse_args()
    root = Path.cwd().resolve()
    base = root/'work/cb3-cn-0306'
    graphs = read(args.graphs)
    if graphs['sourceSnapshotId']!='cn-pc-2451868-planning':raise ValueError('召唤图不是当前客户端来源')
    if args.coffin_only:
        export_coffin_sources(args,root,base,graphs)
        return
    if args.recovery_only:
        export_recovery_sources(args,root,root/'work/cb3-cn-0306',graphs)
        return
    graph_path = 'Config/Battle/Graph/ast_battle_common_only_cast_skill.asset'
    # The graph is verified from current package slices. Do not accept a graph
    # from a different snapshot just because its asset name looks familiar.
    if graphs['sourceSnapshotId'] != 'cn-pc-2451868-planning':
        raise ValueError('召唤图不是当前客户端来源')
    tables = root/'work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable'
    items = {row['id']:row for row in read(tables/'battlefield_item.json')['rows']
        if (row['id'] in args.item_id if args.item_id else row['path']==graph_path)}
    prepared = []
    keys = set()
    for source in sorted(args.source.glob('hero-*')):
        if args.character_id is not None and source.name!=f'hero-{args.character_id}':continue
        with gzip.open(source/'objects.jsonl.gz', 'rt', encoding='utf-8') as stream:
            ids = {obj['data']['fields']['summonUnitId'] for obj in map(json.loads, stream)
                if obj['source']['type'] in ['ConfigTSummonElementParams','ConfigSummonBehaviorData'] and
                (obj['source']['type']!='ConfigSummonBehaviorData' or obj['data']['fields'].get('summonEntityType',{}).get('rawValue')==1)}
        selected = [items[id] for id in sorted(ids & items.keys())]
        if not selected:
            continue
        original = read(source/'intake.json')
        if original['sourceSnapshotId'] != graphs['sourceSnapshotId']:
            raise ValueError('角色与召唤图来源不匹配')
        bundle,object_keys=compile_item_skills(source.name,selected,base,tables)
        if bundle is None:raise ValueError('通用施法图缺少实际技能槽')
        keys.update(object_keys)
        prepared.append((source.name, selected, bundle, object_keys))
    objects = {}
    with gzip.open(base/'source-contracts-2160028-v5/objects.jsonl.gz', 'rt', encoding='utf-8') as stream:
        for obj in map(json.loads, stream):
            if obj['key'] in keys:
                objects[obj['key']] = obj
    if keys - objects.keys():
        raise ValueError('召唤物控制缺少实际对象')
    spec = importlib.util.spec_from_file_location('summon_source_context', root/'scripts/client-hero-bullets.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    context = module.create_context(base, args.schema)
    for obj in objects.values():
        supplement_vectors(obj, context['reader'])
    records = []
    for name, selected, bundle, object_keys in prepared:
        graph_paths={item['path'] for item in selected}
        if len(graph_paths)!=1:raise ValueError('专用Item的不同图必须分别导出，不能静默共用同一图')
        selected_graph_path=next(iter(graph_paths))
        matches=[obj for obj in graphs['objects'] if selected_graph_path==f'Config/Battle/Graph/{obj["data"].get("m_Name")}.asset']
        if len(matches)!=1:raise ValueError(f'缺少唯一当前Item图来源：{selected_graph_path}')
        graph=matches[0]
        nodes = [objects[key] for key in sorted(object_keys)]
        programs = compile_action_programs(bundle, nodes)
        dependencies=collect_layer_dependency_closure(programs['programs'],nodes,
            read(base/'source-contracts-2160028-v5/formulas.json'),context['elements'],context['by_key'],
            supplement=lambda node:supplement_vectors(node,context['reader']))
        nodes=dependencies['objects']
        if bundle['issues']:
            raise ValueError(f'{name}召唤来源不完整：{bundle["issues"]}')
        payload = {'sourceSnapshotId':graphs['sourceSnapshotId'], 'build':bundle['build'], 'ownerKey':bundle['ownerKey'],
            'graphSource':{'path':selected_graph_path, 'packageBuild':graph['packageBuild'], 'logicalName':graph['logicalName'], 'pathId':graph['pathId']},
            'items':selected, 'skills':bundle['skills'], 'controls':bundle['controls'], 'programs':programs['programs'], 'objects':nodes,
            'semanticLayerDependencies':{key:value for key,value in dependencies.items() if key!='objects'},
            'scope':'召唤物实例技能来源；执行能力和整角验收由运行时另行判断'}
        element_ids={node['data']['fields'].get('elementConfigId') for node in nodes}
        skill_ids={skill['skillId'] for skill in bundle['skills']}
        payload['skillDefinitions']=[row for row in read(tables/'skill.json')['rows'] if row['id'] in skill_ids]
        payload['elementParameterOverrides']=[row for row in read(tables/'skillsub_ele_value.json')['rows']
            if row['skillId'] in skill_ids and row['elementId'] in element_ids]
        if all(item['itemType']==4 for item in selected):
            payload['nativeFollowed']={'agent':'FollowedItem','itemType':4,'sourceCode':'Lens.Gameplay.Modules.BigWorld.FollowedItem',
                'bornSlot':1,'finishBroadcastSkillId':48012202,'finishDelayMs':1000,'runtimeIntegrated':False}
        write(args.out/name/'summon-source.json', payload)
        records.append({'ownerKey':bundle['ownerKey'], 'items':len(selected), 'programs':len(programs['programs']), 'objects':len(nodes)})
    write(args.out/'summon-source-report.json', {'sourceSnapshotId':graphs['sourceSnapshotId'], 'records':records, 'wholeRosterAccepted':False})
    print(json.dumps({'characters':len(records), 'records':records}, ensure_ascii=False))


if __name__ == '__main__':
    main()
