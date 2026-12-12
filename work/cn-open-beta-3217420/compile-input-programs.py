"""Compile the public-beta skill control graph to Axis action IR."""

import argparse
import gzip
import importlib.util
import json
import re
import sys
import zlib
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path


REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / 'scripts'))
from client.azur_objects import AzurObjects
from client.action_intake import DEFAULT_MAPPING, discover_owners
from client.hero_action_program import compile_action_programs
from client.hero_bundle import (attach_projectile_damage, bind_damage_levels, bind_effective_damage_levels,
    bind_hero_unit, collect_native_program_element_keys, collect_skill_origins, compile_hero_bundle, compile_native_skill_rows)
from client.mmap_tables import VStrings
from client.native_fields import NativeFields
from client.native_layer_dependencies import collect_layer_dependency_closure, collect_special_runtime_catalog
from client.semantic import read_json, write_json


def references(value):
    if isinstance(value, dict):
        if {'localId', 'assetPathId', 'assetPath'} <= value.keys():
            if not value['null']:
                yield value
            return
        for child in value.values():
            yield from references(child)
    elif isinstance(value, list):
        for child in value:
            yield from references(child)


def load_compiler(filename):
    spec = importlib.util.spec_from_file_location(filename, REPO / 'scripts' / (filename + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def read_global_battle_config(path, roster, config):
    global_export = read_json(path)
    [global_config] = [row for row in global_export['objects']
        if row['assetPath'] == 'assets/resourcesassets/config/battle/ast_globalbattleconfig.asset']
    if not config['sliceVerified'] or not config['build'] == global_export['build'] == global_config['packageBuild'] == roster['dataBuild']:
        raise ValueError('The global battle configuration and element container must be current')
    receipt = global_config['source']
    with Path(receipt['file']).open('rb') as stream:
        stream.seek(receipt['offset'])
        data = stream.read(receipt['size'])
    if len(data) != receipt['size'] or zlib.crc32(data) != receipt['crc32']:
        raise ValueError('The current global battle configuration slice differs from its export')
    return global_config


def export_weak_point(args, roster, config, graph, node_at):
    global_config = read_global_battle_config(args.weak_point_config, roster, config)
    receipt = global_config['source']
    element_id = global_config['data']['weakPointInjectElement']
    assets = {graph.strings.get(path_id): path_id for local_id, path_id in graph.by_key if local_id == 0}

    def element(element_id):
        path = f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{element_id}.asset'
        node = node_at(0, assets[path])
        if node['data']['issues'] or node['data']['fields']['elementConfigId'] != element_id:
            raise ValueError(f'The current weak-point element is incomplete: {path}')
        return node

    root = element(element_id)
    child_ids = root['data']['fields']['baseIntParams'][9:]
    objects = {node['key']: node for node in (root, *(element(id_) for id_ in child_ids))}
    pending = list(objects.values())
    while pending:
        for ref in references(pending.pop()['data']['fields']):
            node = node_at(int(ref['localId']), ref['assetPathId'])
            if node is None or node['data']['issues']:
                raise ValueError(f'The current weak-point dependency is incomplete: {ref}')
            if node['key'] not in objects:
                objects[node['key']] = node
                pending.append(node)
    source = {'sourceSnapshotId': roster['sourceSnapshotId'], 'dataBuild': config['build'], 'packageBuild': config['build'],
        'globalConfigSource': {**receipt, 'currentSliceCrcVerified': True, 'field': 'weakPointInjectElement', 'value': element_id},
        'elementSource': root['source'], 'element': root['data'], 'objects': list(objects.values()),
        'runtimePolicy': 'source-local-weak-performance-state-change-reference',
        'codeEvidence': ['managed-code/WeakBreakSystem-3217420.cs', 'managed-code/WeakBreakStateMachine-3217420.cs',
            'managed-code/WeakBreakPerformance-3217420.cs', 'managed-code/SpecialElement-3217420.cs']}
    cultivation = load_compiler('client-all-character-cultivation')
    catalog = read_json(args.native_tables.parent / 'player-data/cnCharacterCultivationCatalog.json')
    result = cultivation.weak_break_reference(catalog, cultivation.weak_point_element_reference(source))
    write_json(args.out / 'weak-point-source.json', source)
    write_json(args.out / 'cnWeakBreakReference.json', result)
    print(json.dumps({'build': config['build'], 'weakPointElementId': element_id, 'childElementIds': child_ids,
        'objects': len(objects), 'runtimePolicy': source['runtimePolicy']}, ensure_ascii=False))


def export_joint_strike_targets(args, intake, roster):
    build = roster['dataBuild']
    delivery = Path(intake['vstring']['receipt']).parent
    verification = read_json(delivery / 'verification.json')
    if verification['packageVersion'] != build or not verification['sha256AndJsonReadbackPassed']:
        raise ValueError('Joint strike targets require the matching decoded tables')
    tables = delivery / 'delivery/ResourcesAssets/Config/NewTable'
    texts = delivery / 'delivery/ResourcesLang/chs/Table/lang_enemy.json'
    names = {str(row['id']): row['value'] for row in read_json(texts)['rows']}
    enemies = {row['id']: row for row in read_json(tables / 'enemy.json')['rows']}
    [timer] = [row for row in read_json(tables / 'game.json')['rows'] if row['title'] == 'PET_BREAKSKILL_TIMER']
    targets = []
    for enemy_id in sorted(set(args.joint_strike_enemy_id)):
        row = enemies[enemy_id]
        if not row['hpBarWeakness'] or not 0 < row['breakPoint'] < 10000:
            raise ValueError(f'Enemy {enemy_id} has no actionable break gauge')
        points = [int(point) for point in row['kinsAtkPoint'].split('|') if point]
        if any(not row['breakPoint'] < point < 10000 for point in points):
            raise ValueError(f'Enemy {enemy_id} has an unsupported joint strike point')
        targets.append({'enemyId': enemy_id, 'name': names[str(row['name'])],
            'largeThreshold': row['breakPoint'], 'points': points, 'littleWeakMs': row['kinsHitTime']})
    result = {'kind': 'cn-joint-strike-target-source', 'sourceSnapshotId': roster['sourceSnapshotId'],
        'dataBuild': build, 'pointWindowMs': int(timer['value']), 'targets': targets,
        'sources': ['enemy.breakPoint', 'enemy.kinsAtkPoint', 'enemy.kinsHitTime', 'game.PET_BREAKSKILL_TIMER']}
    write_json(args.out / 'cn3217420JointStrikeTargets.json', result)
    print(json.dumps(result, ensure_ascii=False))


def control_occurrences(reader, root, resolve, skill_id):
    control = reader.object(root['controlPointer'], 'ConfigSkillControlData')['fields']
    if control['skillId'] != skill_id or control['framePerSecond'] != root['fps']:
        raise ValueError('Native control identity disagrees with roster')
    players, roots, selected = [], [], {}
    for form, player in enumerate(control['skillPlayers']):
        frame_counts = [value['fields'] for value in player['fields']['frameCountDict']]
        players.append({'sourcePointer': player['sourcePointer'], 'frameCountDict': frame_counts})
        for track_ordinal, ref in enumerate(player['fields']['skillTrackDatas']):
            if ref['null']:
                continue
            track = resolve(ref)
            if track is None:
                raise ValueError('Native form references an absent track: ' + str(ref))
            group = track['data']['fields']
            for line_ordinal, line in enumerate(group['behaviorlineControl']):
                info = line['fields']
                for behavior_ordinal, ref in enumerate(info['behaviorList']):
                    if ref['null']:
                        continue
                    behavior = resolve(ref)
                    if behavior is None:
                        raise ValueError('Native track references an absent behavior: ' + str(ref))
                    selected[behavior['key']] = behavior
                    fields = behavior['data']['fields']
                    roots.append({'sourceKey': behavior['key'], 'type': behavior['source']['type'],
                        'formIndices': [form], 'trackMuted': group['mute'], 'trackGroupIndex': group['trackGroupIndex'],
                        'trackOccurrence': track_ordinal, 'lineOrdinal': line_ordinal, 'behaviorOrdinal': behavior_ordinal,
                        'startFrame': fields['startFrame'], 'endFrame': fields['startFrame'] + fields['frameCount'],
                        'eventFrame': info['eventFrame']})
    pending, missing = list(selected.values()), set()
    while pending:
        for ref in references(pending.pop()['data']['fields']):
            child_key = ref['assetPath'] + '|' + str(ref['localId'])
            if child_key in selected or child_key in missing:
                continue
            child = resolve(ref)
            if child is None:
                missing.add(child_key)
            else:
                selected[child_key] = child
                pending.append(child)
    leaves = []
    for key, node in selected.items():
        if node['source']['type'] != 'ConfigTDamageElementParams':
            continue
        fields = node['data']['fields']
        formula = fields['formulaParams']['fields']
        leaves.append({'sourceKey': key, 'elementId': fields['elementConfigId'],
            'formulaIds': [formula.get('function_1'), formula.get('function_2'), fields.get('function_3')],
            'formulaParameters': formula['formulaParamValues'], 'runtimeReady': False})
    declaration = {'skillId': skill_id, 'source': root, 'fps': root['fps'], 'players': players,
        'rootOccurrences': roots, 'objectKeys': sorted(selected), 'missingReferences': sorted(missing),
        'damageLeaves': leaves, 'runtimeReady': False}
    return declaration, selected


def export_summon_sources(args, intake, roster, tables, texts, reader, root_index, context, resolve, formulas, bullets_compiler):
    build, snapshot = intake['dataBuild'], roster['sourceSnapshotId']
    graph_document = read_json(args.summon_graphs)
    if graph_document['sourceSnapshotId'] != snapshot:
        raise ValueError('Mixed summon graph and combat source builds')
    graph_prefix = 'Assets/ResourcesAssets/'
    graphs = {row['source']['assetPath'].removeprefix(graph_prefix): row for row in graph_document['objects']}
    extracted = Path(intake['vstring']['receipt']).parent
    verification = read_json(extracted / 'verification.json')
    if verification['packageVersion'] != build or not verification['sha256AndJsonReadbackPassed']:
        raise ValueError('Summon rows require the matching decoded table delivery')
    table_dir = extracted / 'delivery/ResourcesAssets/Config/NewTable'
    def table(name):
        return {row['id']: row for row in read_json(table_dir / (name + '.json'))['rows']}
    items, enemies, properties, behavior_rows = (table(name) for name in
        ('battlefield_item', 'enemy', 'unit_property', 'battle_behaviortree'))
    units = {row['id']: row for row in tables['unit']}
    colliders = {row['id']: row for row in tables['unit_collider']}
    old_compiler = load_compiler('client-summoned-items')
    hero_sources = args.hero_sources or REPO / 'src/data/generated/cn-character-sources' / snapshot
    spatial = read_json(args.summon_spatial) if args.summon_spatial else {}
    if spatial and spatial['sourceSnapshotId'] != snapshot:
        raise ValueError('Mixed summon geometry source builds')

    def compile_slots(owner, selected, source_table):
        entries = old_compiler.summon_skill_entries(selected, source_table)
        controls, objects = [], {}
        for skill_id in sorted({entry['skillId'] for entry in entries}):
            matches = root_index.get(skill_id, [])
            if len(matches) != 1:
                raise ValueError(f'Summon slot {skill_id} lacks a unique native control')
            declaration, nodes = control_occurrences(reader, matches[0], resolve, skill_id)
            if declaration['missingReferences']:
                raise ValueError(f'Summon slot {skill_id} has missing object references')
            controls.append(declaration)
            objects.update(nodes)
        if owner['ownerKey'].startswith('pet:'):
            origins = defaultdict(list)
            for entry in entries:
                origins[entry['skillId']].append(entry)
            skills, bound_controls, issues = compile_native_skill_rows(build, origins, tables, texts, controls)
            bundle = {'kind': 'cn-pet-intake-bundle', 'build': build, 'ownerKey': owner['ownerKey'],
                'skills': skills, 'controls': bound_controls, 'issues': issues}
        else:
            owner_row = {'kind': 'cn-native-owner-source-contract', 'build': build, 'rulesetId': roster['rulesetId'],
                'ownerKey': owner['ownerKey'], 'name': owner['name'], 'entries': entries}
            native_tables = {**tables, 'hero_rank': [], 'hero_grade': [], 'hero_grade_effect': []}
            bundle = compile_hero_bundle(owner_row, {'build': build, 'tables': native_tables}, texts, controls)
        if bundle['issues']:
            raise ValueError(f'Summon skill source is incomplete: {bundle["issues"]}')
        seeds = defaultdict(list)
        for key, node in objects.items():
            if node['source']['type'] == 'ConfigCreateBulletBehaviorData':
                for bullet_id in set(bullets_compiler.bullet_ids(node['data'])):
                    seeds[bullet_id].append(key)
        bullet_graph = bullets_compiler.compile_native_bullet_graph(owner['ownerKey'], dict(seeds), context, build=build)
        bullet_graph.update(sourceSnapshotId=snapshot, dataBuild=build)
        if bullet_graph['issues']:
            raise ValueError(f'Summon projectile source is incomplete: {bullet_graph["issues"]}')
        for node in attach_projectile_damage(bundle['controls'], bullet_graph, owner['ownerKey'], build=build):
            key = node['source']['assetPath']+'|'+node['source']['localId']
            objects.setdefault(key, {**node, 'key': key})
        effects = context['by_key']
        keys, _ = collect_native_program_element_keys(objects.keys(), {**effects, **objects})
        objects.update({key: effects[key] for key in sorted(keys - objects.keys()) if key in effects})
        by_control = {row['skillId']: row for row in bundle['controls']}
        skill_ids = {entry['skillId'] for entry in entries}
        overrides = [row for row in tables['skillsub_ele_value'] if row['skillId'] in skill_ids]
        owner_skill_ids = {row['skillId'] for row in owner['skills']}
        levels = {row['level'] for row in tables['skill_level'] if row['skillId'] in owner_skill_ids}
        owned_levels = {skill: levels for skill in skill_ids} if source_table == 'battlefield_item' else None
        bind_effective_damage_levels(bundle['skills'], tables, by_control, overrides, owned_levels)
        for skill in bundle['skills']:
            for level in skill['levels']:
                level['damageBindings'] = bind_damage_levels(by_control[level['controlId']], skill['skillId'], level['sourceRow']['level'], overrides)
        programs = compile_action_programs(bundle, objects.values())['programs']
        return {'skills': bundle['skills'], 'controls': bundle['controls'], 'programs': programs,
            'objects': list(objects.values()), 'skillDefinitions': [row for row in tables['skill'] if row['id'] in skill_ids],
            'elementParameterOverrides': overrides, **({'bulletGraph': bullet_graph} if seeds else {})}

    def default_element(element_id):
        key = f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{element_id}.asset|0'
        node = context['by_key'].get(key)
        if not node or node['data']['fields']['elementConfigId'] != element_id:
            raise ValueError(f'Missing native summon element {element_id}')
        return node

    def close_layers(payload, extra=()):
        roots = {row['key']: row for row in [*payload['objects'], *extra]}
        closure = collect_layer_dependency_closure(payload['programs'], list(roots.values()), formulas,
            context['elements'], context['by_key'])
        payload['objects'] = closure.pop('objects')
        payload['semanticLayerDependencies'] = closure

    records = []
    for hero in roster['characters']:
        hero_id = hero['characterId']
        if (args.summon_actor or args.summon_pet_sources) and hero_id not in args.summon_actor:
            continue
        source = read_json(hero_sources / f'cnCharacterSource_{hero_id}.json')
        owner = source['bundle']
        if source['sourceSnapshotId'] != snapshot or owner['hero']['id'] != hero_id:
            raise ValueError('Mixed hero and summon source builds')
        roots = {}
        for node in [*source['objects'], *source.get('gradeSource', {}).get('objects', [])]:
            if node['source']['type'] not in ('ConfigTSummonElementParams', 'ConfigSummonBehaviorData'):
                continue
            f = node['data']['fields']
            summon_type = (f.get('summonType') or f['summonEntityType'])['rawValue']
            if f['summonUnitId'] > 0:
                roots.setdefault((summon_type, f['summonUnitId']), {})[node['key']] = node
        selected = [items[key] for scope, key in sorted(roots) if scope == 1 and key in items
            and items[key]['itemType'] in (1, 2, 5) and items[key]['path'] in graphs]
        enemy_rows = [enemies[key] for scope, key in sorted(roots) if scope == 0 and key in enemies
            and properties[enemies[key]['propertyId']]['behavior'] in behavior_rows
            and behavior_rows[properties[enemies[key]['propertyId']]['behavior']]['behaviorTree'] in graphs]
        if not selected and not enemy_rows:
            continue
        payload = {'sourceSnapshotId': snapshot, 'build': build, 'ownerKey': hero['ownerKey'], 'items': selected,
            **compile_slots(owner, selected, 'battlefield_item'), 'scope': '公测原生召唤单位技能、图和等级来源'}
        casting_paths = {item['path'] for item in selected if item['itemType'] in (1, 5)}
        if len(casting_paths) > 1:
            raise ValueError('Multiple casting graphs need explicit item routing')
        if casting_paths:
            [path] = casting_paths
            graph = graphs[path]
            payload['graphSource'] = {'path': path, 'packageBuild': graph['packageBuild'],
                'logicalName': graph['logicalName'], 'pathId': graph['pathId']}
        extra = []
        balls = [item for item in selected if item['itemType'] == 2]
        if balls:
            unit = units[owner['hero']['unitId']]
            ball_roots = [node for item in balls for node in roots[(1, item['id'])].values()
                if node['source']['type'] == 'ConfigTSummonElementParams']
            for item in balls:
                parameters = dict(token.split('#', 1) for token in item['stringParam'].split('|') if token)
                extra.extend(default_element(int(element_id)) for element_id in parameters['InjectElements'].split('_'))
            extra.extend(ball_roots)
            payload['nativeRecovery'] = {'agent': 'MiShaRecoverBall', 'itemType': 2,
                'summonSourceKeys': [node['key'] for node in ball_roots],
                'actorUnitSource': {key: unit[key] for key in ('id', 'model', 'modelScale', 'colliderId', 'characterControl')},
                'actorColliderTableSource': colliders[unit['colliderId']], 'runtimeMovementCapsuleBound': False}
        if any(item['id'] == 480141 and item['itemType'] == 5 for item in selected):
            # CoffinItem-3217420.cs: OnBorn, StartDie and LoadHeroGradeConfig.
            elements = [default_element(element_id) for element_id in (480141024, 480141025, 101014129, 101014130, 101014137)]
            extra.extend(elements)
            payload['nativeCoffin'] = {'agent': 'CoffinItem', 'itemType': 5, 'resourceCallbackObserved': False,
                'lifecycleElementSources': {str(node['data']['fields']['elementConfigId']): node['key'] for node in elements},
                **spatial.get('coffin', {}).get(str(hero_id), {})}
        close_layers(payload, extra)
        for enemy in enemy_rows:
            property_row = properties[enemy['propertyId']]
            behavior = behavior_rows[property_row['behavior']]
            ai = graphs[behavior['behaviorTree']]
            enemy_payload = {'sourceSnapshotId': snapshot, 'build': build, 'ownerKey': hero['ownerKey'],
                'nativeEntityKind': 'enemy', 'enemy': enemy, 'unit': units[enemy['unitId']],
                **compile_slots(owner, [enemy], 'enemy'), 'aiGraph': ai['graph'], 'aiSource': ai['source'],
                'attributeSource': old_compiler.collect_enemy_attribute_source(enemy, property_row, table_dir)}
            skill_ids = {row['skillId'] for row in enemy_payload['skills']}
            enemy_payload['sourceTables'] = {'skillsub_logic': [row for row in tables['skillsub_logic'] if row['skillId'] in skill_ids],
                'unit_property': [property_row], 'battle_behaviortree': [behavior]}
            if 'bulletGraph' in enemy_payload:
                enemy_payload['bulletGraph'].update(nativeEntityKind='enemy', enemyId=enemy['id'])
            motion = spatial.get('enemy', {}).get(str(enemy['id']))
            if motion:
                enemy_payload['movementSource'] = motion
            close_layers(enemy_payload)
            payload.setdefault('enemySources', {})[str(enemy['id'])] = enemy_payload
        path = args.out / f'summon-source-{hero_id}.json'
        old_compiler.write(path, payload)
        records.append({'characterId': hero_id, 'items': [item['id'] for item in selected], 'enemies': [row['id'] for row in enemy_rows],
            'programs': len(payload['programs']), 'objects': len(payload['objects']), 'path': str(path),
            'unboundBirths': sorted(set(roots) - {(1, row['id']) for row in selected} - {(0, row['id']) for row in enemy_rows})})
    if args.summon_pet_sources:
        common_path = 'Config/Battle/Graph/ast_battle_common_only_cast_skill.asset'
        graph = graphs[common_path]
        graph_source = {'path': common_path, 'packageBuild': graph['packageBuild'],
            'logicalName': graph['logicalName'], 'pathId': graph['pathId']}
        graph_delay_ms = round(graph['graph']['localBlackboard']['_variables']['Delay']['_value'] * 1000)
        pet_sources = ([args.summon_pet_sources / f'pet-source-{pet_id}.json' for pet_id in sorted(set(args.pet_id))]
            if args.pet_id else sorted(args.summon_pet_sources.glob('pet-source-*.json')))
        for path in pet_sources:
            source = read_json(path)
            pet = source['pet']
            if source['sourceSnapshotId'] != snapshot or source['dataBuild'] != build or path.stem != f'pet-source-{pet["id"]}':
                raise ValueError('Mixed Pet and summoned Item source identities')
            instructions = [instruction for control in source['controls'] for instruction in control['program']['instructions']
                if instruction['behaviorType'] == 'ConfigSummonBehaviorData']
            item_ids = sorted({instruction['fields']['summonUnitId'] for instruction in instructions
                if instruction['fields']['summonEntityType']['rawValue'] == 1})
            selected = [items[item_id] for item_id in item_ids if item_id in items and items[item_id]['path'] == common_path]
            if not selected:
                continue
            owner = {'ownerKey': f'pet:{pet["id"]}', 'skills': list(source['slots'].values())}
            payload = {'sourceSnapshotId': snapshot, 'build': build, 'ownerKey': owner['ownerKey'],
                'petId': pet['id'], 'items': selected, 'graphSource': graph_source, 'graphDelayMs': graph_delay_ms,
                'creationSources': [{key: instruction[key] for key in ('sourceKey', 'startFrame', 'fields')}
                    for instruction in instructions if any(item['id'] == instruction['fields']['summonUnitId'] for item in selected)],
                **compile_slots(owner, selected, 'battlefield_item')}
            control_ids = {control['skillId'] for control in payload['controls']}
            payload['sourceTables'] = {'skillsub_logic': [row for row in tables['skillsub_logic'] if row['skillId'] in control_ids]}
            close_layers(payload)
            output = args.out / f'pet-summon-source-{pet["id"]}.json'
            old_compiler.write(output, payload)
            records.append({'petId': pet['id'], 'items': [item['id'] for item in selected], 'path': str(output),
                'programs': len(payload['programs']), 'objects': len(payload['objects']),
                'unboundBirths': sorted(set(item_ids) - {item['id'] for item in selected})})
    write_json(args.out / 'report.json', {'build': build, 'sourceSnapshotId': snapshot, 'records': records})
    print(json.dumps({'build': build, 'records': records}, ensure_ascii=False))


def export_loadout_sources(args, intake, roster, root_index, context, node_at, formulas):
    """Materialize current control graphs for the existing loadout effect compiler."""
    build, snapshot = intake['dataBuild'], roster['sourceSnapshotId']
    demand = read_json(args.loadout_roots)
    if demand['build'] != build or demand['sourceSnapshotId'] != snapshot:
        raise ValueError('Mixed loadout, control and table sources')
    control_ids = {row['subSkillId'] if row['subskillControlPaths'] else row['skillId'] for row in demand['records']}
    controls, records = [], {}

    def include(nodes):
        added, missing = set(), set()
        queue = list(nodes)
        while queue:
            node = queue.pop()
            key = node['key']
            if key in added:
                continue
            added.add(key)
            records.setdefault(key, node)
            for ref in references(node['data']):
                source_key = ref['assetPath'] + '|' + ref['localId']
                if source_key in added or source_key in missing:
                    continue
                child = node_at(int(ref['localId']), ref['assetPathId'])
                if child is None:
                    missing.add(source_key)
                else:
                    queue.append(child)
        return added, missing

    for control_id in sorted(control_ids):
        matches = root_index.get(control_id, [])
        if len(matches) != 1:
            raise ValueError(f'Loadout control {control_id} is missing or ambiguous')
        [entry] = matches
        root = node_at(int(entry['localId']), entry['assetPathId'])
        keys, missing = include([root])
        controls.append({'controlId': control_id, 'source': root['source'],
            'objectKeys': sorted(keys), 'missing': sorted(missing)})

    elements_by_id = context['elements']
    groups = {12: set(), 13: set()}
    for node in records.values():
        if node['source']['type'] == 'ConfigTTriggerElementParams':
            for entry in node['data']['fields'].get('triggerConditionList', []):
                condition = entry['fields']
                if condition['conditionParam1'] in groups:
                    groups[condition['conditionParam1']].add(condition['conditionParam2'])
    targets = [node for element_id in sorted(groups[12]) for node in elements_by_id.get(element_id, [])
        if node['source']['type'] == 'ConfigTBuffElementParams']
    owners = [node for element_id in range(150, 951, 100) for node in elements_by_id.get(element_id, [])
        if node['source']['type'] == 'ConfigTStackElementParams' and node['source']['localId'] == '0']
    include([*targets, *owners, *(node for eid in groups[13] for node in elements_by_id.get(eid, []))])
    closure = collect_layer_dependency_closure([], list(records.values()), formulas, elements_by_id, context['by_key'])
    output = args.out / 'loadout-native-sources-3217420.json'
    write_json(output, {'sourceBuild': build, 'dataBuild': build, 'build': build, 'sourceSnapshotId': snapshot,
        'controlIds': sorted(control_ids), 'controls': controls, 'records': closure['objects'], 'formulaPrograms': formulas,
        'targetDefinitions': targets, 'ownerDefinitions': owners, 'layerIssues': closure['issues'],
        'scope': '公测装配控制、引用的原始元素与公式；实际触发覆盖由回放验证'})
    print(json.dumps({'output': str(output), 'controls': len(controls), 'objects': len(closure['objects']),
        'incompleteControls': [row['controlId'] for row in controls if row['missing']], 'layerIssues': len(closure['issues'])}, ensure_ascii=False))


def export_pet_sources(args, intake, roster, config, reader, root_index, node_at, context):
    build, snapshot = roster['dataBuild'], roster['sourceSnapshotId']
    config_row = read_global_battle_config(args.pet_field_config, roster, config)
    native = config_row['data']
    field_source = {'sourceSnapshotId': snapshot, 'defaultPackageBuild': config_row['packageBuild'],
        'ordinaryExitDurationMs': round(native['petExitDuration'] * 1000),
        'ordinaryEnterEffectDurationMs': round(native['petFlashEffectDuration'] * 1000),
        'attackSpSharing': {'shareEnergyPercent': native['shareEnergyPercent'],
            'petShareEnergyPercent': native['petShareEnergyPercent'],
            # The DamageElementBase recovery path assigns this for the attacker's pet.
            'mainPetSharePercent': 1},
        'globalConfigSource': config_row['source']}
    delivery = Path(intake['vstring']['receipt']).parent
    verification = read_json(delivery / 'verification.json')
    if verification['packageVersion'] != build or not verification['sha256AndJsonReadbackPassed']:
        raise ValueError('Pet rows require the matching decoded table delivery')
    table_dir = delivery / 'delivery/ResourcesAssets/Config/NewTable'

    def table(name):
        return read_json(table_dir / (name + '.json'))['rows']

    names = {str(row['id']): row['value'] for row in read_json(
        args.native_tables / 'Assets/ResourcesLang/chs/Table/lang_pet.json')['rows']}
    pets = {row['id']: row for row in table('pet') if row['isBattle'] and row['petStayType'] == 1}
    definitions = {row['id']: row for row in table('skill')}
    properties = {row['id']: row for row in table('unit_property')}
    templates = {row['id']: row for row in table('template_value')}
    difficulty = next(row for row in table('template_difficulty') if row['id'] == 5001001)
    level_rows, logic_rows, overrides = (table(name) for name in ('skill_level', 'skillsub_logic', 'skillsub_ele_value'))
    pet_skill_levels, pet_levels, battle_info = (table(name) for name in ('pet_skill', 'pet_level', 'battle_info'))
    attribute_up = table('skillsub_attrup')
    ordinary_poses = {}
    for path in args.pet_ordinary_pose:
        pose = read_json(path)
        if (pose['kind'] != 'cn-pet-fixed-reference-pose' or pose['build'] != build or pose['petId'] not in args.pet_id
            or pose['petId'] in ordinary_poses or not pose['fixedRootAndBoneDuringCast']):
            raise ValueError('The ordinary companion pose needs one current model source per Pet')
        ordinary_poses[pose['petId']] = pose
    launch_poses = defaultdict(list)
    if args.pet_pose_batch:
        poses = read_json(args.pet_pose_batch)
        if poses['kind'] != 'cn-pet-fixed-reference-poses' or poses['build'] != build:
            raise ValueError('Batch launch pose source does not match the installed build')
        for pose in poses['poses']:
            if pose['build'] != build or not pose['fixedRootAndBoneDuringCast'] or not pose['shooterSources']:
                raise ValueError('Invalid native launch pose receipt')
            launch_poses[pose['petId']].append({key: pose[key] for key in (
                'build', 'petId', 'unitId', 'boneName', 'boneLocalPosition', 'animationStates', 'shooterSources',
                'prefabSource', 'playableSource', 'fixedRootAndBoneDuringCast')})
    launch_roots = defaultdict(list)
    for path in args.pet_launch_root_curves:
        catalogue = read_json(path)
        if catalogue['build'] != build:
            raise ValueError('Launch root curves do not match the installed build')
        for launch in catalogue['launches']:
            pet = pets.get(launch['petId'])
            if (launch['build'] != build or not pet or launch['unitId'] != pet['unitId']
                    or not launch['shooterSources'] or not launch['clips']):
                raise ValueError('Invalid Pet launch root curve receipt')
            launch_roots[launch['petId']].append(launch)
    bullets_compiler = load_compiler('client-hero-bullets') if ordinary_poses or args.pet_batch else None

    def resolve(ref):
        return node_at(int(ref['localId']), ref['assetPathId'])

    def skill_list(raw):
        return [tuple(map(int, token.split('#'))) for token in raw.split('|') if token]

    def node_key(ref):
        return ref['assetPath'] + '|' + str(ref['localId'])

    level_index = defaultdict(list)
    for row in level_rows:
        level_index[row['skillId']].append(row)
    logic_index = {row['skillId']: row for row in logic_rows}
    override_index = defaultdict(list)
    for row in overrides:
        override_index[row['skillId']].append(row)
    ai_profiles = {}
    if args.pet_ai_graphs:
        ai_source = read_json(args.pet_ai_graphs)
        if ai_source['dataBuild'] != build:
            raise ValueError('Pet behavior trees must come from the current build')
        ai_profiles = ai_source['profiles']
        ai_objects = {row['pathId']: row for row in ai_source['objects']}
        ai_roots = {row['source']['assetPath'].lower(): row for row in ai_source['objects']}

    @lru_cache(maxsize=None)
    def ready_ai_profile(tree_path):
        root = ai_roots[('Assets/ResourcesAssets/' + tree_path).lower()]
        # The first branch of the root BinarySelector is the battle subtree.
        [selector] = [node for node in root['graph']['nodes'] if node['$type'].endswith('.BinarySelector')]
        battle_edge = next(edge for edge in root['graph']['connections'] if edge['_sourceNode']['$ref'] == selector['$id'])
        battle_node = next(node for node in root['graph']['nodes'] if node['$id'] == battle_edge['_targetNode']['$ref'])
        battle = ai_objects[root['objectReferenceIds'][battle_node['_subTree']['_value']]]
        seen, queue, selectors = set(), [battle], []
        while queue:
            graph = queue.pop(0)
            if graph['pathId'] in seen:
                continue
            seen.add(graph['pathId'])
            for node in graph['graph']['nodes']:
                if '_subTree' in node and node['_subTree'].get('_value'):
                    queue.append(ai_objects[graph['objectReferenceIds'][node['_subTree']['_value']]])
                cond = node.get('_condition', {})
                if (cond.get('$type', '').endswith('.CheckSkillCastCondition') and cond.get('checkType') in (1, 2, 3)
                        and cond.get('skillCheckResult', {}).get('_name') == 'Skill'):
                    selectors.append({'checkType': cond['checkType'], 'maxSlot': cond.get('maxSlot', 100),
                        'list': cond.get('list', []), 'tag': cond.get('responseSkill', 0),
                        'graph': graph['name'], 'node': node.get('$id')})
        slot_checks = [row for row in selectors if row['checkType'] in (1, 2)]
        tag_checks = {row['tag'] for row in selectors if row['checkType'] == 3}
        if not slot_checks or len(tag_checks) > 1:
            raise ValueError('Pet AI has unresolved slot or tag selection in the ready-position case')
        return {'policy': 'source-ready-facing-fixed-target', 'root': root['source']['assetPath'],
            'battle': battle['name'], 'selectors': selectors, 'responseTag': next(iter(tag_checks), None), 'seed': 12345}

    @lru_cache(maxsize=None)
    def read_control(control_id):
        [root] = root_index[control_id]
        control, nodes = control_occurrences(reader, root, resolve, control_id)
        fields = reader.object(root['controlPointer'], 'ConfigSkillControlData')['fields']
        return root, control, nodes, fields['skillPlayers']

    def authored_slots(pet):
        # DataPropertyUtility.InitPetData assigns ordinary slots by row order.
        result = [(slot, skill) for slot, (_, skill, *_) in enumerate(skill_list(pet['skillList']), 1)]
        result.extend((205, row[1]) for row in skill_list(pet['blinkSkillList'])[:1])
        result.extend((206, row[1]) for row in skill_list(pet['signatureSkillList'])[:1])
        result.extend((slot, skill) for slot, skill, *_ in skill_list(pet['breakSkillList']) if slot == 601)
        return result

    def has_public_identity(pet):
        return pet['IsCatch'] or pet['iconographyshow'] == 1

    if args.pet_inventory:
        control_inventory, roster_inventory = {}, []
        bullets = load_compiler('client-hero-bullets')
        for pet in sorted(pets.values(), key=lambda row: row['id']):
            slots = []
            for slot, skill in authored_slots(pet):
                controls = sorted({row['subSkillId'] for row in level_index[skill]})
                slots.append({'slot': slot, 'skillId': skill, 'controlIds': controls})
                for control_id in controls:
                    if control_id in control_inventory:
                        continue
                    matches = root_index.get(control_id, [])
                    if len(matches) != 1:
                        control_inventory[control_id] = {'issue': 'control-source-count', 'matches': len(matches)}
                        continue
                    try:
                        root, control, nodes, players = read_control(control_id)
                    except (ValueError, KeyError, TypeError) as error:
                        control_inventory[control_id] = {'issue': str(error)}
                        continue
                    occurrences = [occurrence for occurrence in control['rootOccurrences'] if not occurrence['trackMuted']]
                    control_inventory[control_id] = {'source': root['assetPath'], 'fps': root['fps'],
                        'forms': [player['frameCountDict'] for player in control['players']],
                        'playerSkillIds': [player['fields']['skillId'] for player in players],
                        'externalTracks': [len(player['fields']['skillTrackDataPaths']) for player in players],
                        'missingReferences': control['missingReferences'],
                        'hitTypes': dict(Counter(nodes[leaf['sourceKey']]['data']['fields']['damageType']['rawValue']
                            for leaf in control['damageLeaves'])),
                        'logic': {key: logic_index.get(control_id, {}).get(key) for key in ('skillTag', 'petSkillLogicTag',
                            'skillLogicType', 'targetType', 'spCost', 'coolDown', 'selfCDGroup', 'publicCDGroup', 'coolDownCount')},
                        'tracks': dict(Counter(row['type'] for row in occurrences)),
                        'states': sorted({nodes[row['sourceKey']]['data']['fields']['selectedStateNameVS']['value']
                            for row in occurrences if row['type'] == 'ConfigAnimationBehaviorData'}),
                        'projectiles': sorted({bullet_id for row in occurrences if row['type'] == 'ConfigCreateBulletBehaviorData'
                            for bullet_id in bullets.bullet_ids(nodes[row['sourceKey']]['data'])}),
                        'targetEffects': dict(Counter(nodes[ref['assetPath'] + '|' + str(ref['localId'])]['source']['type']
                            for row in occurrences if row['type'] == 'ConfigInjectToTargetElementBehaviorData'
                            for ref in references(nodes[row['sourceKey']]['data']['fields'])
                            if ref['assetPath'] + '|' + str(ref['localId']) in nodes))}
            roster_inventory.append({'petId': pet['id'], 'name': names.get(str(pet['name'])),
                'unitId': pet['unitId'], 'element': pet['element'], 'behaviorType': pet['behaviorType'],
                'publicIdentity': has_public_identity(pet), 'catchable': pet['IsCatch'], 'illustrated': pet['iconographyshow'] == 1,
                'slots': slots})
        write_json(args.out / 'pet-inventory.json', {'dataBuild': build, 'sourceSnapshotId': snapshot,
            'pets': roster_inventory, 'controls': control_inventory})
        return

    @lru_cache(maxsize=None)
    def compile_control(control_id, owner_key, uses_projectile, form_index=0):
        root, control, decoded_nodes, players = read_control(control_id)
        nodes = dict(decoded_nodes)
        if args.pet_batch:
            player = players[form_index]
        else:
            [player] = players
        fields = player['fields']
        hide = fields['TrackGroupHideData']['fields']
        if control['missingReferences'] or fields['skillTrackDataPaths']:
            raise ValueError(f'Pet control {control_id} has unresolved tracks')
        if args.pet_batch:
            roots = [row for row in control['rootOccurrences'] if form_index in row['formIndices'] and not row['trackMuted'] and
                (row['trackGroupIndex'] <= 0 or not hide['TrackGroupHideMask'] & (1 << row['trackGroupIndex']))]
            active_nodes = {row['sourceKey']: nodes[row['sourceKey']] for row in roots}
            queue = list(active_nodes.values())
            while queue:
                for ref in references(queue.pop()['data']['fields']):
                    key = node_key(ref)
                    if key not in active_nodes:
                        active_nodes[key] = nodes[key]
                        queue.append(nodes[key])
            nodes = active_nodes
            control = {**control, 'rootOccurrences': roots,
                'damageLeaves': [dict(leaf) for leaf in control['damageLeaves'] if leaf['sourceKey'] in nodes]}
        bullet_graph = None
        if uses_projectile:
            seeds = defaultdict(list)
            for key, node in nodes.items():
                if node['source']['type'] == 'ConfigCreateBulletBehaviorData':
                    for bullet_id in set(bullets_compiler.bullet_ids(node['data'])):
                        seeds[bullet_id].append(key)
            if seeds:
                bullet_graph = bullets_compiler.compile_native_bullet_graph(owner_key, dict(seeds), context, build=build,
                    skip_missing_target_elements=args.pet_batch)
                if bullet_graph['issues'] or not args.pet_batch and len(bullet_graph['bullets']) != 1:
                    raise ValueError(f'Pet control {control_id} has unresolved projectiles: {bullet_graph["issues"]}')
                bullet_graph.update(sourceSnapshotId=snapshot, dataBuild=build)
                for node in attach_projectile_damage([control], bullet_graph, owner_key, build=build):
                    key = node['source']['assetPath'] + '|' + node['source']['localId']
                    nodes.setdefault(key, {**node, 'key': key})
        bundle = {'kind': 'cn-pet-intake-bundle', 'build': build, 'ownerKey': owner_key, 'controls': [control]}
        [program] = compile_action_programs(bundle, nodes.values())['programs']
        no_incoming = []
        for inst in program['instructions']:
            if inst['fields'].get('independentUse'):
                raise ValueError(f'Pet control {control_id} requires an independent player')
            if inst['behaviorType'] == 'ConfigTrackGroupSelectBehaviorData':
                raise ValueError(f'Pet control {control_id} changes its native track groups')
            group = control['rootOccurrences'][inst['ordinal']]['trackGroupIndex']
            if args.pet_batch or not group or not hide['TrackGroupHideMask'] & (1 << group):
                continue
            effects = inst['fields'].get('elementDataList', [])
            if inst['behaviorType'] != 'ConfigInjectToOwnElementBehaviorData' or not effects:
                raise ValueError(f'Pet control {control_id} requires a track-group selector')
            for ref in effects:
                buff = nodes[node_key(ref)]
                children = buff['data']['fields'].get('injectElementDataList', [])
                if buff['source']['type'] != 'ConfigTBuffElementParams' or not children or any(
                    nodes[node_key(child)]['source']['type'] != 'ConfigTImmuneElementParams' for child in children
                ):
                    raise ValueError(f'Pet control {control_id} has a gameplay track outside the fixed reference')
            no_incoming.append({'sourceKey': inst['sourceKey'], 'trackGroupIndex': group})
        [frame_count] = [row['frameCount'] for row in control['players'][form_index]['frameCountDict'] if row['key'] == 0]
        return {'controlId': control_id, 'playerSkillId': fields['skillId'], 'playerCount': len(players), 'frameCount': frame_count,
            'fps': root['fps'], 'source': root, 'program': program,
            'trackGroupHideData': hide, 'noIncomingTracks': no_incoming}, control['damageLeaves'], nodes, bullet_graph

    units = {row['id']: row for row in table('unit')} if args.pet_batch else {}
    def build_pet(pet_id):
        pet = pets[pet_id]
        if args.pet_batch:
            authored = authored_slots(pet)
            slot_skills = dict(authored)
            if len(slot_skills) != len(authored) or not {205, 206, 601}.issubset(slot_skills):
                raise ValueError('Pet source includes missing or competing skill slots')
            if pet['propertyId'] not in properties:
                raise ValueError(f'Missing current unit_property row {pet["propertyId"]}')
        else:
            [blink] = [row[1] for row in skill_list(pet['blinkSkillList']) if row[0] == 205]
            [signature] = [row[1] for row in skill_list(pet['signatureSkillList'])]
            slot_skills = {205: blink, 206: signature}
            if args.pet_joint_strike:
                [joint_strike] = [row[1] for row in skill_list(pet['breakSkillList']) if row[0] == 601]
                slot_skills[601] = joint_strike
        source_pose = ordinary_poses.get(pet_id)
        if source_pose:
            [(slot, ordinary_skill, _)] = skill_list(pet['skillList'])
            if slot != 1 or source_pose['unitId'] != pet['unitId']:
                raise ValueError('Ordinary slot and pose must belong to the same companion')
            slot_skills[slot] = ordinary_skill
        owned = {skill for key in ('fixedSkillList', 'fPropertyskillList', 'breakSkillList', 'rPropertyskillList', 'skillList')
            for _, skill, *_ in skill_list(pet[key])} | set(slot_skills.values())
        static_skills = {skill for skill in owned if definitions.get(skill, {}).get('skillType') == 2}
        relevant_rows = [row for skill in set(slot_skills.values()) for row in level_index[skill]]
        control_ids = sorted({row['subSkillId'] for row in relevant_rows})
        ordinary_control = None
        if source_pose:
            [ordinary_control] = {row['subSkillId'] for row in relevant_rows if row['skillId'] == slot_skills[1]}
        controls, leaves, objects = {}, {}, {}
        ordinary_graph, batch_graphs = None, []
        for control_id in control_ids:
            controls[control_id], leaves[control_id], nodes, bullet_graph = compile_control(
                control_id, 'pet:batch' if args.pet_batch else f'pet:{pet_id}', args.pet_batch or control_id == ordinary_control)
            if bullet_graph:
                ordinary_graph = bullet_graph
                batch_graphs.append(bullet_graph)
            objects.update({key: node for key, node in nodes.items() if '/Battle/Element/' in node['source']['assetPath']})
        alternate_forms, unresolved_forms = [], []
        linked_skills, unresolved_linked_skills = {}, []
        if args.pet_batch:
            def cast_requests(nodes):
                return {(effect['param1'], effect['param3']) for node in nodes
                    if node['source']['type'] == 'ConfigTTriggerElementParams'
                    for group in ('zeroEffectList', 'triggerEffectList', 'finishEffectList')
                    for item in node['data']['fields'].get(group, [])
                    if (effect := item['fields']).get('effectType', {}).get('rawValue') == 1
                    and effect.get('targetType', {}).get('rawValue') == 0
                    and not effect.get('bParam3') and effect['param1'] > 0}

            def compile_linked_skill(skill_id, slot, from_initial_slot):
                # InitBaseSkillDataBySlot and SkillCasterExecutor.LoadSkill
                # both use level one when the native slot has no owned level.
                [row] = [level for level in level_index[skill_id] if level['level'] == 1]
                control_id = row['subSkillId']
                definition = definitions[skill_id]
                if control_id not in controls:
                    compiled, damage_leaves, nodes, graph = compile_control(control_id, 'pet:batch', True)
                    controls[control_id], leaves[control_id] = compiled, damage_leaves
                    if graph:
                        batch_graphs.append(graph)
                    objects.update({key: node for key, node in nodes.items() if '/Battle/Element/' in node['source']['assetPath']})
                relevant_rows.append(row)
                level = {'level': 1, 'controlId': control_id, 'sourceRow': row,
                    'bindings': bind_damage_levels({'damageLeaves': leaves[control_id]}, skill_id, 1, override_index[skill_id])}
                linked_skills[skill_id] = {'skillId': skill_id, 'slot': slot, 'definition': definition, 'levels': [level],
                    'initialPassive': from_initial_slot}

            fixed_passives = {slot: skill for slot, skill, *_ in skill_list(pet['fPropertyskillList'])}
            for slot, skill_id in sorted(fixed_passives.items()):
                try:
                    [level] = [row for row in level_index[skill_id] if row['level'] == 1]
                    logic = logic_index[level['subSkillId']]
                    if logic['skillLogicType'] != 6:
                        continue
                    validity = logic['skillValidityCondition']
                    conditions = validity.split('|') if isinstance(validity, str) else []
                    if not conditions or len(conditions) != len(set(conditions)) or not set(conditions) <= {'2', '3', '4'}:
                        raise ValueError(f'Unsupported Pet passive validity: {validity}')
                    compile_linked_skill(skill_id, slot, True)
                except (ValueError, KeyError, TypeError) as error:
                    unresolved_linked_skills.append({'skillId': skill_id, 'slot': slot, 'issue': str(error)})

            known_skill_ids = set(slot_skills.values()) | set(linked_skills)
            known_slots = {skill: slot for key in ('fixedSkillList', 'fPropertyskillList', 'breakSkillList')
                for slot, skill, *_ in skill_list(pet[key])}
            attempted = set(known_skill_ids)
            while True:
                requests = cast_requests([*objects.values(), *(node for graph in batch_graphs
                    for node in graph.get('elementSources', []))])
                pending_skills = sorted({skill for skill, _ in requests} - attempted)
                if not pending_skills:
                    break
                for skill_id in pending_skills:
                    attempted.add(skill_id)
                    try:
                        compile_linked_skill(skill_id, known_slots.get(skill_id, 0), False)
                        known_skill_ids.add(skill_id)
                    except (ValueError, KeyError, TypeError) as error:
                        unresolved_linked_skills.append({'skillId': skill_id, 'issue': str(error)})

            def form_requests(nodes):
                return {(f['skillID'], f['subSkillIndex']) for node in nodes.values()
                    if node['source']['type'] == 'ConfigTSwitchSkillIndexElementParams'
                    and (f := node['data']['fields']).get('skillID') in known_skill_ids and f.get('subSkillIndex', 0) > 0}
            switch_forms = form_requests(objects)
            pending = switch_forms | {(skill, index) for skill, index in requests if skill in known_skill_ids and index > 0}
            visited = set()
            while pending:
                skill_id, requested_index = min(pending)
                pending.remove((skill_id, requested_index))
                visited.add((skill_id, requested_index))
                rows = [row for row in relevant_rows if row['skillId'] == skill_id]
                for control_id in sorted({row['subSkillId'] for row in rows}):
                    requested = {'skillId': skill_id, 'controlId': control_id, 'requestedSkillIndex': requested_index}
                    try:
                        players = read_control(control_id)[3]
                        # SkillPlayer.SwitchSkillIndex clamps the requested index before choosing a player.
                        form_index = min(requested_index, len(players) - 1)
                        if not form_index:
                            continue
                        variant, alternate_leaves, nodes, graph = compile_control(control_id, 'pet:batch', True, form_index)
                        levels = [{'level': row['level'], 'bindings': bind_damage_levels({'damageLeaves': alternate_leaves},
                            skill_id, row['level'], override_index[skill_id])} for row in rows if row['subSkillId'] == control_id]
                    except (ValueError, KeyError, TypeError) as error:
                        unresolved_forms.append({**requested, 'issue': str(error)})
                        continue
                    alternate_forms.append({**variant, 'skillId': skill_id, 'requestedSkillIndex': requested_index, 'levels': levels})
                    if graph:
                        batch_graphs.append(graph)
                    objects.update({key: node for key, node in nodes.items() if '/Battle/Element/' in node['source']['assetPath']})
                    form_effects = form_requests(nodes)
                    switch_forms.update(form_effects)
                    pending.update(form_effects - visited)
        slots = {}
        for slot, skill_id in slot_skills.items():
            rows = sorted((row for row in relevant_rows if row['skillId'] == skill_id), key=lambda row: row['level'])
            if not rows:
                raise ValueError(f'Pet {pet_id} slot {slot} has no level rows')
            slots[str(slot)] = {'skillId': skill_id, 'definition': definitions[skill_id],
                'levels': [{'level': row['level'], 'controlId': row['subSkillId'], 'sourceRow': row,
                    'bindings': bind_damage_levels({'damageLeaves': leaves[row['subSkillId']]},
                        skill_id, row['level'], override_index[skill_id])} for row in rows]}
        payload = {'kind': 'cn-pet-command-reference-source', 'sourceSnapshotId': snapshot, 'dataBuild': build,
            'rulesetId': roster['rulesetId'], 'binding': 'normal-companion-signature-and-blink',
            'pet': {**{key: pet[key] for key in ('id', 'unitId', 'propertyId', 'petStayType', 'signatureSkillList', 'blinkSkillList')},
                'name': names[str(pet['name'])], 'maxLevel': max(row['lv'] for row in pet_levels)},
            'fieldSource': field_source, 'slots': slots, 'controls': list(controls.values()), 'objects': list(objects.values()),
            'sourceTables': {'skillsub_logic': [logic_index[control_id] for control_id in controls],
                'pet_skill': [row for row in pet_skill_levels if row['petId'] == pet_id]},
            'attributeSource': {'baseTemplate': templates[properties[pet['propertyId']]['baseAttributeId']],
                'difficultyTemplate': templates[difficulty['baseAttribute']], 'difficultyId': difficulty['id'],
                'ratioFilter': [1, 3, 5, 201, 229, 230], 'skillAttrUp': [row for row in attribute_up if row['id'] in static_skills],
                'battleInfo': [row for row in battle_info if 51 <= row['attrVal'] <= 60
                    or row['attrVal'] in (1, 3, 5, 6, 7, 8, 21, 23, 24, 29, 107, 222, 229, 230)]}}
        if source_pose:
            program = controls[ordinary_control]['program']
            states = [inst['fields']['selectedStateNameVS']['value'] for inst in program['instructions']
                if inst['behaviorType'] == 'ConfigAnimationBehaviorData']
            if states != source_pose['animationStates']:
                raise ValueError(f'Ordinary control {ordinary_control} differs from the verified playable states')
            pose = {key: source_pose[key] for key in ('unitId', 'sourcePrefab', 'boneName', 'boneLocalPosition',
                'animationStates', 'fixedRootAndBoneDuringCast')}
            pose.update(controlId=ordinary_control, bulletId=ordinary_graph['bullets'][0]['bulletId'],
                enterOffsetQ16={key: native['petEnterOffset'][key]['_serializedValue'] for key in ('x', 'y', 'z')})
            payload['fieldSource'] = {**field_source, 'ordinaryProjectilePoses': {str(pet_id): pose}}
            payload['binding'] = 'normal-companion-signature-blink-and-ordinary'
            payload['ordinaryResponseSource'] = {'skillList': pet['skillList'], 'slots': [1], 'runtimeReady': True,
                'contactPolicy': 'source-stationary-point-contact-reference'}
            payload['ordinaryBulletGraph'] = ordinary_graph
        if args.pet_batch:
            payload['alternateForms'] = [row for row in alternate_forms if (row['skillId'], row['requestedSkillIndex']) in switch_forms]
            triggered_forms = [row for row in alternate_forms if (row['skillId'], row['requestedSkillIndex']) not in switch_forms]
            if triggered_forms:
                payload['triggeredSkillForms'] = triggered_forms
            payload['unresolvedAlternateForms'] = unresolved_forms
            if launch_poses[pet_id]:
                payload['launchPoses'] = launch_poses[pet_id]
            if launch_roots[pet_id]:
                payload['launchRootCurves'] = launch_roots[pet_id]
            unit = units[pet['unitId']]
            payload['binding'] = 'normal-companion-source-slot-catalogue'
            if linked_skills:
                payload['linkedSkills'] = list(linked_skills.values())
            if unresolved_linked_skills:
                payload['unresolvedLinkedSkills'] = unresolved_linked_skills
            payload['sourceTables']['skillsub_ele_value'] = [row for skill in sorted(set(slot_skills.values()) | set(linked_skills))
                for row in override_index[skill]]
            payload['pet'].update(behaviorType=pet['behaviorType'], element=pet['element'],
                availability={'catchable': pet['IsCatch'], 'illustrated': pet['iconographyshow'] == 1})
            if ai_profiles and (ai_config := ai_profiles.get(str(pet_id))) and ai_config.get('behaviorTree'):
                payload['aiSource'] = {**ready_ai_profile(ai_config['behaviorTree']), 'profileId': ai_config['id']}
            payload['unitSource'] = {key: unit[key] for key in ('id', 'model', 'animatorConfig', 'modelScale', 'petModelScale')}
            payload['unresolvedAncillarySkills'] = sorted(owned - definitions.keys())
            payload['ordinaryResponseSource'] = {'skillList': pet['skillList'],
                'slots': sorted(slot for slot in slot_skills if slot < 200), 'contactPolicy': 'stationary-assumed-contact-reference'}
            if batch_graphs:
                by_id = {bullet['bulletId']: bullet for graph in batch_graphs for bullet in graph['bullets']}
                payload['bulletGraph'] = {**batch_graphs[0], 'ownerKey': f'pet:{pet_id}', 'seeds': {
                    bullet_id: sorted({key for graph in batch_graphs for key in graph['seeds'].get(bullet_id, [])})
                    for bullet_id in sorted({key for graph in batch_graphs for key in graph['seeds']})},
                    'bullets': list(by_id.values()), 'elementSources': list({node['key']: node for graph in batch_graphs
                        for node in graph['elementSources']}.values()),
                    'missingTargetEffects': [row for graph in batch_graphs for row in graph.get('missingTargetEffects', [])]}
                # ConsumePackElement reads Player inventory by numeric element
                # ID. Those stack definitions are not UObject references.
                pack_nodes = [*payload['objects'], *payload['bulletGraph']['elementSources']]
                stock_ids = {element_id for node in pack_nodes
                    if node['source']['type'] == 'ConfigTConsumePackElementParams'
                    for element_id in node['data']['fields'].get('elementArr', [])}
                for element_id in sorted(stock_ids):
                    key = f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{element_id}.asset|0'
                    stock = context['by_key'].get(key)
                    if (stock and stock['source']['type'] == 'ConfigTStackElementParams'
                            and stock['data']['fields'].get('elementConfigId') == element_id):
                        objects.setdefault(key, {**stock, 'key': key})
                payload['objects'] = list(objects.values())
        if args.pet_joint_strike or args.pet_batch:
            slow_curve = native['jointStrikeSkillSlowCurve']
            keys = [{field: {'_serializedValue': str(knot[field]['_serializedValue']), 'fractionalBits': 16}
                for field in ('time', 'value', 'inSlope', 'outSlope')} for knot in slow_curve['keys']]
            payload['fieldSource'] = {**payload['fieldSource'], 'jointStrike': {
                'displacementSeconds': native['jointStrikeSkillDisplacementTime'],
                'slowSeconds': native['jointStrikeSkillSlowTime'],
                'slowCurve': {'keys': keys, 'Length': keys[-1]['time'], 'warpMode': {'rawValue': slow_curve['warpMode']}},
                'triggerDistance': native['jointStrikeSkillTriggerDistance'],
                'triggerHeight': native['jointStrikeSkillTriggerHeight']}}
        return payload, control_ids

    exported, uncompiled = [], []
    requested = set(args.pet_id) or {pet['id'] for pet in pets.values() if args.pet_batch}
    for pet_id in sorted(requested):
        try:
            payload, control_ids = build_pet(pet_id)
        except (ValueError, KeyError, TypeError) as error:
            if not args.pet_batch:
                raise
            uncompiled.append({'petId': pet_id, 'publicIdentity': has_public_identity(pets[pet_id]), 'issue': str(error)})
            continue
        path = args.out / f'pet-source-{pet_id}.json'
        path.write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        exported.append({'petId': pet_id, 'publicIdentity': has_public_identity(pets[pet_id]),
            'controls': control_ids, 'objects': len(payload['objects']), 'file': path.name})
    write_json(args.out / 'pet-source-report.json', {'dataBuild': build, 'exported': exported, 'uncompiled': uncompiled})
    print(json.dumps({'dataBuild': build, 'exported': len(exported), 'uncompiled': len(uncompiled), 'output': str(args.out)}, ensure_ascii=False))


def expand_sources(args, intake, roster, reader, node_at, stack_enum=None, config=None):
    build = intake['dataBuild']
    graph = reader.graph
    tables_dir = args.native_tables / 'Assets/ResourcesAssets/Config/NewTable'
    docs = {name: read_json(tables_dir / (name + '.json')) for name in ('hero', 'hero_rank', 'hero_grade', 'hero_grade_effect',
        'skill', 'skill_level', 'skillsub_logic', 'skillsub_ele_value', 'unit', 'unit_collider', 'unit_collider_runtime',
        'game', 'battle_info')}
    if any(doc['source']['build'] != build for doc in docs.values()):
        raise ValueError('Mixed owner source tables')
    tables = {name: doc['rows'] for name, doc in docs.items()}
    owners, issues = discover_owners(args.native_tables, DEFAULT_MAPPING, [hero['ownerKey'] for hero in roster['characters']])
    if issues or any(owner['issues'] for owner in owners):
        raise ValueError('Unparsed owner skill list: ' + str([owner['issues'] for owner in owners if owner['issues']]))
    owner_index = {owner['key']: {**owner, 'kind': 'cn-native-owner-source-contract',
        'build': build, 'rulesetId': roster['rulesetId'], 'ownerKey': owner['key']} for owner in owners}
    root_index, effects, effects_by_id, bullets = defaultdict(list), {}, defaultdict(list), defaultdict(list)
    for item in graph.by_key.values():
        kind = item['type']
        if kind not in ('ConfigSkillControlConfig', 'ConfigBulletConfig') and not kind.endswith('ElementParams'):
            continue
        path = graph.strings.get(item['assetPathId'])
        if not path:
            continue
        if kind == 'ConfigSkillControlConfig':
            match = re.search(r'/skill_control_([1-9]\d*)\.asset$', path, re.IGNORECASE)
            if not match or item['localId'] != 0:
                continue
            pointer_field = reader.schema[kind]['skillControlData']['offset']
            pointer = graph.read(item['pointer'] + pointer_field, '<I')[0]
            fields = reader.schema['ConfigSkillControlData']
            sid = graph.read(pointer + fields['skillId']['offset'], '<i')[0]
            fps = graph.read(pointer + fields['framePerSecond']['offset'], '<i')[0]
            if sid == int(match[1]) and fps > 0:
                root_index[sid].append({'assetPath': path, 'localId': str(item['localId']), 'controlPointer': pointer, 'fps': fps,
                    **({'assetPathId': item['assetPathId']} if args.loadout_roots else {})})
        elif kind == 'ConfigBulletConfig':
            bullets[path].append(item)
        elif '/Battle/Element/' in path:
            node = node_at(item['localId'], item['assetPathId'])
            effects[node['key']] = node
            element_id = node['data']['fields'].get('elementConfigId')
            if element_id:
                effects_by_id[element_id].append(node)
    context = {'graph': graph, 'reader': reader, 'paths': bullets, 'elements': effects_by_id,
        'by_key': effects, 'readEffect': effects.get}
    if args.pet_field_config:
        export_pet_sources(args, intake, roster, config, reader, root_index, node_at, context)
        return
    bullets_compiler = load_compiler('client-hero-bullets')
    grades_compiler = load_compiler('client-all-character-grades')
    runtime_compiler = load_compiler('client-all-character-runtime-data')
    public_dir = args.native_tables.parent
    texts = read_json(args.native_tables / 'skill-texts.json')
    grade_catalog = read_json(public_dir / 'player-data/cnCharacterCultivationCatalog.json')
    break_reference = read_json(public_dir / 'player-data/cnWeakBreakReference.json')
    formula_source = read_json(public_dir / 'native-formula-source.json')
    if grade_catalog['dataBuild'] != build or break_reference['dataBuild'] != build or formula_source['build'] != build:
        raise ValueError('Mixed grade or formula source')
    [native_formulas] = [node['data']['array'] for node in read_json(public_dir / 'native-formula-objects.json')['objects']
        if 'array' in node['data']]
    formulas = [dict(row, build=build) for row in native_formulas]
    if len({row['id'] for row in formulas}) != formula_source['formulaCount']:
        raise ValueError('Missing or duplicate native formulas')
    if args.loadout_roots:
        export_loadout_sources(args, intake, roster, root_index, context, node_at, formulas)
        return
    if args.summon_graphs:
        def resolve(ref):
            return node_at(int(ref['localId']), ref['assetPathId'])
        export_summon_sources(args, intake, roster, tables, texts, reader, root_index, context, resolve, formulas, bullets_compiler)
        return
    game_rows = [row for row in tables['game'] if row['title'] in ('SKILL_MIN_CD_PER', 'MASTERY_CONSTANT', 'MASTERY_CONSTANT_1')]
    runtime_catalog = collect_special_runtime_catalog(tables['game'], stack_element_ids=stack_enum.values()) if stack_enum else None
    sources, records = [], []
    for hero in roster['characters']:
        owner = owner_index[hero['ownerKey']]
        controls, objects, control_issues = [], {}, []
        origins = collect_skill_origins(owner, tables, hero['characterId'])
        for sid in sorted(origins):
            matches = root_index.get(sid, [])
            if len(matches) != 1:
                control_issues.append({'skillId': sid, 'reason': 'missing-or-ambiguous-control', 'matches': len(matches)})
                continue
            try:
                declaration, selected = control_occurrences(reader, matches[0], lambda ref: node_at(int(ref['localId']), ref['assetPathId']), sid)
                controls.append(declaration)
                objects.update(selected)
            except (KeyError, TypeError, ValueError) as error:
                control_issues.append({'skillId': sid, 'reason': str(error)})
        bundle = compile_hero_bundle(owner, {'build': build, 'tables': tables}, texts, controls)
        bundle.update(sourceSnapshotId=roster['sourceSnapshotId'], dataBuild=build, secondPassive=hero['secondPassive'])
        bundle['unitBinding'] = bind_hero_unit(bundle['hero'], tables['unit'], tables['unit_collider'], tables['unit_collider_runtime'])
        seeds = defaultdict(list)
        for node in objects.values():
            if node['source']['type'] == 'ConfigCreateBulletBehaviorData':
                for bullet_id in set(bullets_compiler.bullet_ids(node['data'])):
                    seeds[bullet_id].append(node['key'])
        bullet_graph = bullets_compiler.compile_native_bullet_graph(owner['ownerKey'], dict(seeds), context, build=build)
        bullet_graph.update(sourceSnapshotId=roster['sourceSnapshotId'], dataBuild=build)
        for node in attach_projectile_damage(bundle['controls'], bullet_graph, owner['ownerKey'], build=build):
            key = node['source']['assetPath']+'|'+node['source']['localId']
            objects.setdefault(key, {**node, 'key': key})
        keys, references_by_id = collect_native_program_element_keys(objects.keys(), {**effects, **objects})
        objects.update({key: effects[key] for key in keys - objects.keys() if key in effects})
        bundle['numericElementReferences'] = references_by_id
        by_skill = {control['skillId']: control for control in bundle['controls']}
        bind_effective_damage_levels(bundle['skills'], tables, by_skill, tables['skillsub_ele_value'])
        for skill in bundle['skills']:
            for level in skill['levels']:
                control = by_skill.get(level['controlId'])
                if control:
                    level['damageBindings'] = bind_damage_levels(control, skill['skillId'], level['sourceRow']['level'], tables['skillsub_ele_value'])
        programs = compile_action_programs(bundle, objects.values())
        programs.update(sourceSnapshotId=roster['sourceSnapshotId'], dataBuild=build)
        layer_closure = collect_layer_dependency_closure(programs['programs'], list(objects.values()), formulas, effects_by_id, effects,
            runtime_catalog=runtime_catalog)
        objects = layer_closure['objects']
        skills = {row['skillId']: row for row in bundle['skills']}
        slots = []
        for index, sid in enumerate(hero['skillSystem'][:4]):
            skill = skills[sid]
            action = next((row for row in hero['actions'] if row['skillId'] == sid), None)
            slots.append({'skillId': sid, 'systemIndex': index, 'label': action['standardName'] if action else '反击技',
                'name': skill['levels'][0]['text']['skillName']['text'],
                'levels': [{key: row['sourceRow'][key] for key in ('level', 'heroLevel', 'heroRank')} |
                    {'sourceRowId': row['sourceRow']['id']} for row in skill['levels']],
                'source': f'hero[{hero["characterId"]}].skillSystem[{index}]'})
        hero['skillLevelSlots'] = slots
        hero['normalChain'] = runtime_compiler.normal_chain(hero, bundle, programs, args.out, objects, tables['skillsub_logic'])
        grade_source = grades_compiler.collect_grade_source(hero, grade_catalog,
            {'bundle': bundle, 'sourceSnapshotId': roster['sourceSnapshotId'], 'objects': objects},
            context, formulas, bullets_compiler)
        element_ids = {node['data']['fields'].get('elementConfigId') for node in objects + grade_source['objects']}
        source_tables = {name: [row for row in tables[name] if row.get('skillId', row.get('id')) in skills]
            for name in ('skill', 'skill_level', 'skillsub_logic')}
        source_tables.update(skillsub_ele_value=[row for row in tables['skillsub_ele_value'] if row['elementId'] in element_ids],
            skillsub_ele_valueScope='all-source-elements', battle_info=tables['battle_info'],
            cooldown_game=[row for row in game_rows if row['title']=='SKILL_MIN_CD_PER'],
            damageGameTable={'source': docs['game']['source'], 'rows': game_rows}, weakBreakReference=break_reference)
        payload = {'schemaVersion': 1, 'sourceSnapshotId': roster['sourceSnapshotId'], 'bundle': bundle, 'programs': programs,
            'formulas': formulas, 'objects': objects, 'sourceTables': source_tables, 'gradeSource': grade_source,
            'actionPresentations': runtime_compiler.build_action_presentations(hero, bundle, source_tables['skillsub_logic']),
            **({'bulletGraph': bullet_graph} if seeds else {})}
        if layer_closure['runtimeQueries']:
            payload['runtimeElementDependencies'] = {
                'kind': 'source-special-runtime-element-catalog', 'build': build, 'sourceSnapshotId': roster['sourceSnapshotId'],
                'resonanceElementIds': runtime_catalog[8]['elementIds'],
                'randomStackElementIds': runtime_catalog[9]['elementIds'][:-1],
                'randomDispelElementId': runtime_catalog[9]['elementIds'][-1],
                'sourceFiles': [(tables_dir / 'game.json').as_posix(), args.layout.as_posix()],
                'queries': layer_closure['runtimeQueries'], 'runtimeAccepted': False,
            }
        sources.append((hero, payload))
        records.append({'characterId': hero['characterId'], 'name': hero['name'], 'skills': len(skills),
            'controls': len(controls), 'forms': len(programs['programs']), 'objects': len(objects),
            'bullets': len(bullet_graph['bullets']), 'normalMaxInputs': hero['normalChain']['maxInputs'],
            'issues': control_issues, 'bulletIssues': bullet_graph['issues'], 'gradeIssues': grade_source['issues'],
            'layerIssues': layer_closure['issues'], 'normalGaps': hero['normalChain']['missingTargets']})
        print(json.dumps({key:value for key,value in records[-1].items() if not isinstance(value,list)}, ensure_ascii=False), flush=True)
    runtime_compiler.attach_shared_consume_stacks([payload for _, payload in sources])
    roster['evidence'] = ['work/cn-open-beta-3217420/combat-containers/report.json',
        'work/cn-open-beta-3217420/native-tables/report.json', 'work/cn-open-beta-3217420/native-formula-source.json']
    for hero, payload in sources:
        payload['roster'] = {**roster, 'characters': [hero], 'fullRosterCharacterCount': len(sources)}
        path = args.out / f'cnCharacterSource_{hero["characterId"]}.json'
        runtime_compiler.write(path, payload)
    write_json(args.out / 'roster.json', roster)
    write_json(args.out / 'report.json', {'build':build,'sourceSnapshotId':roster['sourceSnapshotId'],
        'characters':len(records),'records':records,'runtimeReady':False})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--intake', type=Path, required=True)
    parser.add_argument('--native-tables', type=Path, required=True)
    parser.add_argument('--layout', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--expand-owners', action='store_true', help='Bind the complete declared hero skill, grade and projectile sources')
    mode.add_argument('--summon-graphs', type=Path, help='Emit summon source payloads from these current graphs')
    mode.add_argument('--loadout-roots', type=Path, help='Extract the exact current loadout controls and element definitions')
    mode.add_argument('--weak-point-config', type=Path, help='Extract the current weak point from this verified global battle configuration')
    mode.add_argument('--joint-strike-enemy-id', type=int, action='append', default=[],
        help='Extract the current joint strike thresholds of each named enemy row')
    mode.add_argument('--pet-field-config', type=Path, help='Extract declared combat Pet signature slots against this global battle configuration')
    parser.add_argument('--pet-id', type=int, action='append', default=[])
    parser.add_argument('--pet-inventory', action='store_true', help='Inventory all current battle Pet slots and distinct controls')
    parser.add_argument('--pet-batch', action='store_true', help='Compile the declared default combat slots in one pass')
    parser.add_argument('--pet-ai-graphs', type=Path, help='Bind the current Pet behavior trees to the batch')
    parser.add_argument('--pet-ordinary-pose', type=Path, action='append', default=[],
        help='Add the ordinary projectile from a current pose receipt, once per Pet')
    parser.add_argument('--pet-pose-batch', type=Path, help='Bind verified static launch poses from the current default package')
    parser.add_argument('--pet-launch-root-curves', type=Path, action='append', default=[],
        help='Bind current companion launch motion catalogues')
    parser.add_argument('--pet-joint-strike', action='store_true', help='Include the current Pet break skill in slot 601')
    parser.add_argument('--hero-sources', type=Path)
    parser.add_argument('--summon-actor', type=int, action='append', default=[])
    parser.add_argument('--summon-spatial', type=Path)
    parser.add_argument('--summon-pet-sources', type=Path, help='Compile common casting items from current Pet control declarations')
    args = parser.parse_args()
    intake, layout = read_json(args.intake), read_json(args.layout)
    roster = read_json(args.native_tables / 'roster.json')
    build = intake['dataBuild']
    if not build == roster['dataBuild'] == roster['mechanicsBuild'] == layout['build']:
        raise ValueError('Control, roster and layout builds differ')
    args.out.mkdir(parents=True, exist_ok=False)
    if args.joint_strike_enemy_id:
        export_joint_strike_targets(args, intake, roster)
        return
    [config] = [item for item in intake['decoded'] if item['assetPath'].endswith('/azurconfig.bytes')]
    pool = Path(intake['vstring']['path']).read_bytes()[4120:]
    graph = AzurObjects(Path(config['output']).read_bytes(), VStrings(pool))
    # The public getters return the final authored knot time (or zero).
    # They are computed getters, with no serialized Length field.
    for kind, value_type in (('ConfigMyCurve', 'MyFloat'), ('ConfigAnimationCurve', 'float')):
        layout['types'][kind]['Length'] = {'type': value_type,
            'derived': {'operation': 'last-curve-key-time', 'arrayField': 'keys'},
            'method': f'{kind}.Length (3217420)'}
    reader = NativeFields(graph, layout['types'], layout['readers'], layout['enums'])
    inputs = read_json(args.native_tables / 'input-controls.json')

    @lru_cache(maxsize=None)
    def node_at(local_id, path_id):
        item = graph.by_key.get((local_id, path_id))
        if item is None:
            return None
        source = graph.identity(item)
        return {'key': source['assetPath'] + '|' + source['localId'], 'source': source,
            'data': reader.object(item['pointer'], item['type'])}

    def resolve(ref):
        return node_at(int(ref['localId']), ref['assetPathId'])

    if args.weak_point_config:
        export_weak_point(args, roster, config, graph, node_at)
        return
    if args.pet_field_config and not (args.pet_id or args.pet_inventory or args.pet_batch):
        parser.error('--pet-field-config needs at least one --pet-id')
    if args.expand_owners or args.summon_graphs or args.loadout_roots or args.pet_field_config:
        expand_sources(args, intake, roster, reader, node_at, layout.get('runtimeEnums', {}).get('EStackElementType'), config)
        return

    summaries = []
    for hero in roster['characters']:
        owner = hero['ownerKey']
        controls, issues, objects = [], [], {}
        for action in hero['actions']:
            skill_id = action['skillId']
            try:
                [root] = inputs[str(skill_id)]
                declaration, selected = control_occurrences(reader, root, resolve, skill_id)
                # Let the shared compiler validate field and reference shape for
                # each input so a gap in one form leaves evidence for the others.
                compile_action_programs({'kind': 'cn-hero-intake-bundle', 'build': build, 'ownerKey': owner,
                    'controls': [declaration]}, selected.values())
                controls.append(declaration)
                objects.update(selected)
            except (KeyError, TypeError, ValueError) as error:
                issues.append({'skillId': skill_id, 'error': str(error)})
        bundle = {'kind': 'cn-hero-intake-bundle', 'build': build, 'sourceSnapshotId': roster['sourceSnapshotId'],
            'rulesetId': roster['rulesetId'], 'ownerKey': owner, 'name': hero['name'], 'controls': controls, 'runtimeReady': False}
        programs = compile_action_programs(bundle, objects.values())
        programs['sourceSnapshotId'] = roster['sourceSnapshotId']
        source = {'bundle': bundle, 'programs': programs, 'objects': list(objects.values()), 'issues': issues}
        with gzip.open(args.out / f'{owner.replace(":", "-")}.json.gz', 'wt', encoding='utf-8') as stream:
            json.dump(source, stream, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
        summaries.append({'characterId': hero['characterId'], 'name': hero['name'],
            'inputs': len(hero['actions']), 'compiledInputs': len(controls),
            'nativeForms': sum(len(control['players']) for control in controls), **programs['summary'],
            'missingReferences': sum(len(control['missingReferences']) for control in controls),
            'objectFieldIssueCodes': dict(Counter(issue['code'] for node in objects.values() for issue in node['data']['issues'])),
            'issues': issues})
    report = {'build': build, 'sourceSnapshotId': roster['sourceSnapshotId'], 'characters': len(summaries),
        'inputs': sum(row['inputs'] for row in summaries), 'compiledInputs': sum(row['compiledInputs'] for row in summaries),
        'forms': sum(row['programCount'] for row in summaries), 'instructions': sum(row['instructionCount'] for row in summaries),
        'missingReferences': sum(row['missingReferences'] for row in summaries),
        'records': summaries, 'runtimeReady': False}
    write_json(args.out / 'report.json', report)
    print(json.dumps({key: value for key, value in report.items() if key != 'records'}, ensure_ascii=False))


if __name__ == '__main__':
    main()
