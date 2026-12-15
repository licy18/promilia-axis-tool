"""Extract and cross-check all Mode 1 & Mode 2 Abyss rooms from CN 3217420 against the installed client."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import struct
import sys


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
NATIVE = ROOT / 'work/cn-open-beta-3217420'
EXTRACTOR = Path(r'C:\Codex\AzPr Extractor\work\cn-pc-3217420-text-tables')
SNAPSHOT = Path(r'C:\PC2\Codex\AzPr\work\cn-pc-3217420-knowledge-20261124\stage\Assets')
VSTRINGS = EXTRACTOR / 'native/decoded/vstring_vstring.bin'
MANIFEST_DIR = Path(r'C:\AP\AzurPromilia\AzurPromilia_Game\AzurPromilia_Data\.res\raw_base_package\ManifestFiles')
sys.path.insert(0, str(EXTRACTOR))
sys.path.insert(0, str(ROOT / 'scripts'))
import export
from export_mmap_tables import parse_table
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields


def detect_latest_build():
    builds = sorted(
        (int(m.group(1)), m.group(1))
        for path in MANIFEST_DIR.glob('00_raw_base_package_*.bytes')
        if (m := re.search(r'_(\d+)\.bytes$', path.name))
    )
    if not builds:
        raise FileNotFoundError(f'No raw_base_package manifest found in {MANIFEST_DIR}')
    return builds[-1][1]


def directory(data, at):
    count, = struct.unpack_from('<I', data, at)
    at += 4
    items = {}
    for _ in range(count):
        length, = struct.unpack_from('<I', data, at)
        at += 4
        name = data[at:at + length].decode('ascii')
        at += length
        items[name], = struct.unpack_from('<I', data, at)
        at += 4
    return items, at


def read_rows(data, entries, name, strings):
    at = entries[name]
    length, = struct.unpack_from('<I', data, at)
    return parse_table(data[at + 4:at + 4 + length], strings)[0]['rows']


def read_snapshot_rows(name):
    return json.loads((SNAPSHOT / 'ResourcesAssets/Config/NewTable' / f'{name}.json').read_text(encoding='utf-8-sig'))['rows']


def read_snapshot_lang_rows(name):
    return json.loads((SNAPSHOT / 'ResourcesLang/chs/Table' / f'lang_{name}.json').read_text(encoding='utf-8-sig'))['rows']


def pick(rows, ids, key='id'):
    return [row for row in rows if int(row[key]) in ids]


def read_element_sources():
    azur_cfg = (NATIVE / 'combat-containers/azurconfig.bin').read_bytes()
    layout = json.loads((NATIVE / 'managed-layout-runtime-stacks.json').read_bytes())
    assert layout['build'] == '3217420'
    graph = AzurObjects(azur_cfg, VStrings(VSTRINGS.read_bytes()[4120:]))
    reader = NativeFields(graph, layout['types'], layout['readers'], layout['enums'])
    sources = {}
    for node in graph.by_key.values():
        if node['localId'] != 0:
            continue
        path = graph.strings.get(node['assetPathId']) or ''
        match = re.search(r'/Battle/Element/Assets/ast_(\d+)\.asset$', path)
        if match:
            element_id = int(match[1])
            if element_id in sources:
                raise ValueError(f'Ambiguous native element {element_id}')
            sources[element_id] = (path, node)
    return sources, reader, sha256(azur_cfg).hexdigest()


def read_environment_definitions():
    sources, reader, _ = read_element_sources()
    return {
        element_id: (node, reader.object(node['pointer'], node['type'])['fields'])
        for element_id, (path, node) in sources.items()
        if re.search(r'/ast_17001\d+\.asset$', path)
    }


def update_observed_elements(captures, *, check=False):
    observed_path = ROOT / 'src/data/cn3217420ObservedElements.json'
    original = observed_path.read_bytes()
    observed = json.loads(original)
    sources, reader, digest = read_element_sources()
    if observed['build'] != '3217420' or observed['azurConfigSha256'] != digest:
        raise ValueError('Observed element catalog does not match the frozen 3217420 configuration')
    used_ids = set()
    for capture in captures:
        for row in json.loads(capture.read_bytes())['timeline']:
            if row['kind'] == 'element_info':
                buff = (row.get('expanded') or {}).get('buff') or {}
                if type(buff.get('cfg_id')) is int:
                    used_ids.add(buff['cfg_id'])
    ids_by_type = {}
    for element_id, (_, node) in sorted(sources.items()):
        ids_by_type.setdefault(node['type'], []).append(element_id)
    observed['nativeElementIdsByType'] = dict(sorted(ids_by_type.items()))
    property_ids = used_ids.intersection(ids_by_type['ConfigTChangePropertyElementParams'])
    for element_id in sorted(property_ids):
        path, node = sources[element_id]
        fields = reader.object(node['pointer'], node['type'])['fields']
        if fields['elementConfigId'] != element_id:
            raise ValueError(f'Native element key mismatch for {path}')
        entry = {
            'source': {'assetPath': path, 'localId': str(node['localId']), 'type': node['type']},
            'data': {'fields': fields},
        }
        saved = observed['elements'].setdefault(str(element_id), entry)
        if saved['source'] != entry['source'] or any(fields.get(key) != value for key, value in saved['data']['fields'].items()):
            raise ValueError(f'Observed definition differs from frozen source: {path}')
    rows_path = NATIVE / 'native-tables/Assets/ResourcesAssets/Config/NewTable/skillsub_ele_value.json'
    existing = {row['id']: row for row in observed['overrides']}
    frozen_rows = json.loads(rows_path.read_bytes())['rows']
    for row in frozen_rows:
        if row['elementId'] not in property_ids:
            continue
        previous = existing.get(row['id'])
        if previous is None:
            observed['overrides'].append(row)
        elif previous != row:
            raise ValueError(f'Observed override differs from frozen rows: {row["id"]}')
    generated = (json.dumps(observed, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf-8')
    if check:
        if generated != original:
            raise ValueError('Observed element catalog differs from the frozen capture extraction')
    else:
        observed_path.write_bytes(generated)
    print(json.dumps({'build': observed['build'], 'nativeTypes': len(ids_by_type), 'nativeElements': len(sources),
                      'observedPropertyElements': len(property_ids), 'definitions': len(observed['elements']),
                      'overrides': len(observed['overrides']), 'bytes': len(generated)}))


def build_environment(buff_row, buff_name, by_element):
    enemy_buff_id = int(buff_row.get('monsterbuffid') or 0)
    actor_buff_id = int(buff_row.get('buffid') or 0)
    root_id = enemy_buff_id or actor_buff_id
    node, fields = by_element[root_id]
    refs = sorted(set(int(x) for x in re.findall(r'17001\d{3}', json.dumps(fields))) - {root_id})

    if enemy_buff_id:
        env = {'id': buff_row['id'], 'enemyBuffId': enemy_buff_id, 'name': buff_name}
        for ref_id in refs:
            child_node, child_fields = by_element[ref_id]
            if child_node['type'] == 'ConfigTChangePropertyElementParams':
                attr_id = child_fields['attributeID']['rawValue']
                calc_type = child_fields['calculateType']['rawValue']
                val = child_fields['formulaParams']['fields']['formulaParamValues'][0]
                if attr_id == 221 and calc_type == 0:
                    env['breakDamageUpBasisPoints'] = val
        env['runtimeCoverage'] = 'static-property-modeled' if 'breakDamageUpBasisPoints' in env else 'trigger-event-unmodeled'
        return env

    env = {'id': buff_row['id'], 'actorBuffId': actor_buff_id, 'name': buff_name}
    static_modifiers = []
    trigger_element_ids = []
    for ref_id in refs:
        child_node, child_fields = by_element[ref_id]
        if (child_node['type'] == 'ConfigTChangePropertyElementParams'
                and child_fields['checkType']['rawValue'] == 0
                and child_fields['changeType']['rawValue'] == 0
                and not child_fields.get('defaultConditions')
                and not child_fields.get('changePeopertyConditionArrayDatas')):
            calc_type = child_fields['calculateType']['rawValue']
            bucket = {0: 'base', 1: 'dynamicExtra', 2: 'dynamicPercent'}.get(calc_type)
            if bucket:
                static_modifiers.append({
                    'elementId': ref_id,
                    'attributeId': child_fields['attributeID']['rawValue'],
                    'bucket': bucket,
                    'valueRaw': child_fields['formulaParams']['fields']['formulaParamValues'][0],
                })
                continue
        trigger_element_ids.append(ref_id)
    if len(static_modifiers) == 1:
        mod = static_modifiers[0]
        env['actorPropertyElementId'] = mod['elementId']
        env['name'] = buff_name
        env['actorModifier'] = {
            'attributeId': mod['attributeId'],
            'bucket': mod['bucket'],
            'valueRaw': mod['valueRaw'],
        }
        env['runtimeCoverage'] = 'static-property-modeled'
    elif len(static_modifiers) > 1:
        env['actorModifiers'] = static_modifiers
        env['runtimeCoverage'] = 'static-property-modeled'
    else:
        env['runtimeCoverage'] = 'trigger-event-unmodeled'
        if trigger_element_ids:
            env['triggerElementIds'] = trigger_element_ids
    return env


def main():
    export.BUILD = detect_latest_build()
    base_path, base, base_md5 = export.checked_manifest('raw_base_package')
    [asset] = [item for item in base['assets'] if item.asset_path_key == 1]
    pool, pool_source = export.read_asset(base_path, base, base_md5, asset)
    strings = export.Strings(pool)
    assert strings.get(asset.asset_path_key).lower() == export.VSTRING
    maps_path, maps, maps_md5 = export.checked_manifest('raw_streaming_package')
    [asset] = [item for item in maps['assets'] if (strings.get(item.asset_path_key) or '').lower() == export.TABLE_DATA]
    data, source = export.read_asset(maps_path, maps, maps_md5, asset)
    config, at = directory(data, 4120)
    language_count, = struct.unpack_from('<I', data, at)
    at += 4
    chs = None
    for _ in range(language_count):
        length, = struct.unpack_from('<I', data, at)
        at += 4
        language = data[at:at + length].decode('ascii')
        items, at = directory(data, at + length)
        if language == 'chs':
            chs = items

    # Fixed-buff Mode 1 (塑流圜影 10001..10007) and Mode 2 (恒溯圜影 20001..20007).
    # Mode 3 (汐变圜影 30001..30007 / 101001..101107) uses player-selectable buffGroupid.
    snap_levels = [row for row in read_snapshot_rows('abbys_level') if row['mode'] in (1, 2)]
    floor_ids = {row['id'] for row in snap_levels}
    buff_ids = {row['buffId'] for row in snap_levels}
    room_ids = {int(token) for row in snap_levels for token in str(row['dungeonId']).split('|') if token}
    snap_dungeons = {row['id']: row for row in read_snapshot_rows('dungeon') if row['id'] in room_ids}
    scene_ids = {row['groupId'] + 6121 for row in snap_dungeons.values()}
    snap_groups = {row['id']: row for row in read_snapshot_rows('world_enemy_group')}
    snap_packs = {row['id']: row for row in read_snapshot_rows('enemy_pack')}
    snap_enemies = {row['id']: row for row in read_snapshot_rows('enemy')}
    snap_units = {row['id']: row for row in read_snapshot_rows('unit_property')}
    snap_templates = {row['id']: row for row in read_snapshot_rows('template_value')}
    snap_buffs = {row['id']: row for row in read_snapshot_rows('abbys_buff') if row['id'] in buff_ids}

    # Generate display names strictly from frozen 3217420 ResourcesLang/chs/Table/lang_abbys_{level,buff}.json.
    # Live installed client chs strings are only cross-checked below and never written into the 3217420 catalog.
    frozen_level_lang_rows = read_snapshot_lang_rows('abbys_level')
    frozen_buff_lang_rows = read_snapshot_lang_rows('abbys_buff')
    chs_level_texts = {int(row['id']): row['value'] for row in frozen_level_lang_rows}
    chs_buff_texts = {int(row['id']): row['value'] for row in frozen_buff_lang_rows}
    by_element = read_environment_definitions()

    used_group_ids = set()
    used_pack_ids = set()
    used_enemy_ids = set()
    floors_out = []
    attack_by_room_pack = {}

    for lv in snap_levels:
        buff_row = snap_buffs[lv['buffId']]
        floor_name = chs_level_texts[int(lv['name'])]
        buff_name = chs_buff_texts[int(buff_row['name'])]
        environment = build_environment(buff_row, buff_name, by_element)
        rooms_out = []
        for room_id in [int(token) for token in str(lv['dungeonId']).split('|') if token]:
            dungeon = snap_dungeons[room_id]
            level = dungeon['diffType']
            scene_id = dungeon['groupId'] + 6121
            worldmap = read_snapshot_rows(f'worldmap_{scene_id}')
            spawners = {row['id']: row['expandId'] for row in worldmap if row.get('spawnerId') == 99016}
            multipliers = {}
            spawn_order = []
            for token in str(dungeon['difficultIndex']).split('|'):
                if not token:
                    continue
                parts = [int(x) for x in token.split('#')]
                oid = parts[0]
                if oid not in multipliers:
                    multipliers[oid] = {}
                    spawn_order.append(oid)
                for i in range(1, len(parts), 2):
                    multipliers[oid][str(parts[i])] = parts[i + 1]
            waves_out = []
            for oid in spawn_order:
                gid = spawners[oid]
                used_group_ids.add(gid)
                raw_packs = [int(x) for x in str(snap_groups[gid]['enemyList']).split('|') if x]
                counts = Counter(raw_packs)
                ordered_packs = list(dict.fromkeys(raw_packs))
                wave_enemies = []
                for pack_id in ordered_packs:
                    pack = snap_packs[pack_id]
                    enemy = snap_enemies[pack['enemyId']]
                    used_pack_ids.add(pack_id)
                    used_enemy_ids.add(pack['enemyId'])
                    unit = snap_units[pack['propertyId'] or enemy['propertyId']]
                    base_tid = unit['baseAttributeId']
                    growth_tid = (3000 + (pack['templateID'] or enemy['enemyType'])) * 1000 + level
                    attack = [
                        int(next(token.split('#')[1] for token in snap_templates[tid]['baseAttribute'].split('|')
                                 if token.startswith('1#')))
                        for tid in (base_tid, growth_tid)
                    ]
                    attack_by_room_pack[f'{room_id}:{pack_id}'] = {
                        'level': level, 'templateIds': [base_tid, growth_tid], 'attack': attack,
                    }
                    wave_enemies.append({
                        'enemyId': pack['enemyId'], 'packId': pack_id, 'count': counts[pack_id], 'attackTemplate': attack,
                    })
                waves_out.append({
                    'spawnObjectId': oid, 'spawnGroupId': gid, 'attributeMultipliers': multipliers[oid], 'enemies': wave_enemies,
                })
            rooms_out.append({'id': room_id, 'level': level, 'sceneId': scene_id, 'waves': waves_out})
        floors_out.append({'floorId': lv['id'], 'name': floor_name, 'environment': environment, 'rooms': rooms_out})

    rows_to_compare = {
        'abbys_level': (floor_ids, 'id'),
        'abbys_buff': (buff_ids, 'id'),
        'dungeon': (room_ids, 'id'),
        'dungeon_scene': (scene_ids, 'id'),
        'world_enemy_group': (used_group_ids, 'id'),
        'battle_info': ({5, 1, 3, 7, 8, 52, 53, 201, 221, 222, 229, 230, 234}, 'attrVal'),
        'enemy': (used_enemy_ids, 'id'),
        'enemy_pack': (used_pack_ids, 'id'),
        'element_type': (set(range(10)), 'id'),
    }
    for sid in sorted(scene_ids):
        rows_to_compare[f'worldmap_{sid}'] = (None, 'id')

    result = {}
    for name, (ids, key) in rows_to_compare.items():
        current_all = read_rows(data, config, name, strings)
        old_all = read_snapshot_rows(name)
        if ids is None:
            current = [row for row in current_all if row.get('spawnerId') == 99016]
            old = [row for row in old_all if row.get('spawnerId') == 99016]
        else:
            current = pick(current_all, ids, key)
            old = pick(old_all, ids, key)
        result[name] = {'current': current, 'unchanged': current == old}
        if current != old:
            result[name]['previous'] = old

    level_text_ids = {int(lv['name']) for lv in snap_levels}
    buff_text_ids = {
        int(buff[field]) for buff in result['abbys_buff']['current'] for field in ('name', 'simpleDesc1', 'simpleDesc2')
    }
    language_tables = {}
    for lang_name, text_ids, frozen_rows in (
        ('abbys_level', level_text_ids, frozen_level_lang_rows),
        ('abbys_buff', buff_text_ids, frozen_buff_lang_rows),
    ):
        current_lang = sorted(pick(read_rows(data, chs, lang_name, strings), text_ids), key=lambda r: int(r['id']))
        frozen_lang = sorted(pick(frozen_rows, text_ids), key=lambda r: int(r['id']))
        entry = {'current': current_lang, 'unchanged': current_lang == frozen_lang}
        if current_lang != frozen_lang:
            entry['previous'] = frozen_lang
        language_tables[lang_name] = entry
    texts = language_tables['abbys_buff']['current']
    observed_path = ROOT / 'src/data/cn3217420ObservedElements.json'
    observed = json.loads(observed_path.read_bytes())
    identities = {(row['elementId'], row['skillId'], row['level']) for row in observed['overrides']}
    current_overrides = [
        row for row in read_rows(data, config, 'skillsub_ele_value', strings)
        if (row['elementId'], row['skillId'], row['level']) in identities
    ]

    def content(rows):
        return {
            (row['elementId'], row['skillId'], row['level']): (
                sorted(token for token in row['valueParam'].split('|') if token), row['overrideDuration']
            )
            for row in rows
        }

    old_content, current_content = content(observed['overrides']), content(current_overrides)
    differences = [
        {'elementId': key[0], 'skillId': key[1], 'level': key[2],
         'previous': old_content.get(key), 'current': current_content.get(key)}
        for key in sorted(identities) if old_content.get(key) != current_content.get(key)
    ]
    override_crosscheck = {
        'count': len(current_overrides), 'sameContent': not differences,
        'differenceCount': len(differences), 'differences': differences,
    }

    abyss_catalog = {'sourceSnapshotId': 'cn-pc-3217420-planning', 'floors': floors_out}
    abyss_path = ROOT / 'src/data/cn3217420AbyssRooms.json'
    abyss_path.write_text(json.dumps(abyss_catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    output = {
        'build': export.BUILD, 'provenance': source, 'vstring': pool_source,
        'floorCount': len(floors_out), 'roomCount': sum(len(f['rooms']) for f in floors_out),
        'tables': result, 'languageTables': language_tables, 'buffTexts': texts, 'attackByRoomPack': attack_by_room_pack,
        'observedSkillOverrides': override_crosscheck,
    }
    (HERE / 'source-rules.json').write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({
        'build': export.BUILD,
        'floors': len(floors_out),
        'rooms': sum(len(f['rooms']) for f in floors_out),
        'tables': {name: {'rows': len(entry['current']), 'unchanged': entry['unchanged']} for name, entry in result.items()},
        'languageTables': {name: {'rows': len(entry['current']), 'unchanged': entry['unchanged']} for name, entry in language_tables.items()},
        'observedSkillOverrides': {k: v for k, v in override_crosscheck.items() if k != 'differences'},
    }, ensure_ascii=False))


if __name__ == '__main__':
    if len(sys.argv) > 1:
        from argparse import ArgumentParser
        parser = ArgumentParser()
        parser.add_argument('--observed-elements', nargs='+', type=Path, required=True)
        parser.add_argument('--check', action='store_true')
        args = parser.parse_args()
        update_observed_elements(args.observed_elements, check=args.check)
    else:
        main()
