"""Compile frozen 3217420 pet-gene controls with the regular native action compiler."""

import argparse
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
import runpy


HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
SNAPSHOT = 'cn-pc-3217420-planning'
BUILD = '3217420'
DEFAULT_TABLES = Path('C:/Codex/AzPr Extractor/outputs/cn-pc-3217420-text-tables/delivery')
DEFAULT_OUTPUT = REPO / 'src/data/generated/cn3217420PetGeneSkills.json'
SPECIAL = {533040, 533041, 533042, 533809, 533823}
REGISTER_WHEN_INACTIVE = {532089, 532090, 532091}
HYBRID = {533801, 533810, 533814}
BLOCKED = {
    531096: '固定单目标击杀后没有后续战斗目标',
    532089: '固定木桩无来袭，缺少低于 50% 生命事件',
    532090: '固定木桩无来袭，缺少低于 50% 生命事件',
    532091: '固定木桩无来袭，缺少低于 50% 生命事件',
    532095: '固定木桩默认满生命，低血轮询条件未满足',
    532096: '固定木桩默认满生命，低血轮询条件未满足',
    532097: '固定木桩默认满生命，低血轮询条件未满足',
    533804: '普通固定 Boss 不属于 KiBoBoss 实体类型',
    533811: '固定 Boss 不属于原生 Elite 怪物类型',
    536021: '3217420 原生控制未挂载元素，两个引用为空',
    536028: '固定木桩默认满生命，低血轮询条件未满足',
}
# Selection is intentionally separate from graph extraction. It is extended
# only when the fixed-Boss dispatcher supports the whole enabled graph.
EXECUTABLE = {
    531019, 531035, 531053, 531054, 531067, 531068, 531069, 531123, 531124,
    531159, 531160, 532038, 532039, 532040, 532041, 532042, 532043, 532044,
    532045, 532046, 532047, 532048, 532049, 532050, 532051, 532052, 532053,
    532054, 532055, 532056, 532057, 532058, 532059, 532060, 532061, 532062,
    532063, 532064, 532065, 532066, 532067, 532068, 532069, 532070, 532071,
    532072, 532073, 532074, 532075, 532076, 532077, 532078, 532079, 532080,
    532081, 532082, 532083, 532084, 532085, 532086, 532087, 532088, 532092,
    532093, 532094, 532098, 532099, 532100, 532101, 532102, 532103, 533040,
    533041, 533042, 533801, 533802, 533803, 533805, 533806, 533807, 533808,
    533809, 533810, 533812, 533813, 533814, 533817, 533820, 533823, 533824,
    536001, 536003, 536005, 536006, 536009, 536012, 536013, 536014, 536016,
    536017, 536019, 536020, 536022, 536027,
}


def digest(data: bytes) -> str:
    return sha256(data).hexdigest()


def build(delivery: Path, output: Path) -> None:
    compiler = runpy.run_path(str(HERE / 'compile-input-programs.py'))
    read_json = compiler['read_json']
    source_tables = delivery / 'ResourcesAssets/Config/NewTable'
    table_hashes = {}

    def table(name: str):
        path = source_tables / f'{name}.json'
        table_hashes[name] = digest(path.read_bytes())
        return read_json(path)['rows']

    skills = {row['id']: row for row in table('skill')}
    genes = {
        row['id'] for row in table('pet_dna') if skills[row['id']]['skillType'] == 1
    } | SPECIAL | HYBRID
    assert len(genes) == 115
    levels = defaultdict(list)
    for row in table('skill_level'):
        if row['skillId'] in genes and row['level'] == 1:
            levels[row['skillId']].append(row)
    logic = {row['skillId']: row for row in table('skillsub_logic')}
    overrides = defaultdict(list)
    for row in table('skillsub_ele_value'):
        if row['skillId'] in genes and row['level'] == 1:
            overrides[row['skillId']].append(row)

    receipt = read_json(HERE / 'combat-containers/report.json')
    layout = read_json(HERE / 'managed-layout-runtime-stacks.json')
    assert receipt['dataBuild'] == layout['build'] == BUILD
    blob = (HERE / 'combat-containers/azurconfig.bin').read_bytes()
    pool = Path(receipt['vstring']['path']).read_bytes()[4120:]
    assert digest(blob) == 'c590dbb2720eb45d23d900734bcb4968f5139aeff41eb51e3c9b9832c0dafe87'
    assert digest(pool) == 'cf8b8516e6e98ee7ca860f189e9248538e9264a44c0d4c7598d0fbf5d7eaaac1'
    graph = compiler['AzurObjects'](blob, compiler['VStrings'](pool))
    for kind, value_type in [('ConfigMyCurve', 'MyFloat'), ('ConfigAnimationCurve', 'float')]:
        layout['types'][kind]['Length'] = {
            'type': value_type,
            'derived': {'operation': 'last-curve-key-time', 'arrayField': 'keys'},
            'method': f'{kind}.Length ({BUILD})',
        }
    reader = compiler['NativeFields'](graph, layout['types'], layout['readers'], layout['enums'])

    def resolve(reference):
        item = graph.by_key.get((int(reference['localId']), reference['assetPathId']))
        if item is None:
            return None
        source = graph.identity(item)
        return {
            'key': f"{source['assetPath']}|{source['localId']}",
            'source': source,
            'data': reader.object(item['pointer'], item['type']),
        }

    controls_by_id = {}
    for item in graph.by_key.values():
        if item['type'] != 'ConfigSkillControlConfig' or item['localId'] != 0:
            continue
        path = graph.strings.get(item['assetPathId']) or ''
        match = re.search(r'/skill_control_(\d+)\.asset$', path)
        if not match or (skill_id := int(match[1])) not in genes:
            continue
        assert skill_id not in controls_by_id, f'duplicate control {skill_id}'
        offset = reader.schema[item['type']]['skillControlData']['offset']
        pointer = graph.read(item['pointer'] + offset, '<I')[0]
        fields = reader.schema['ConfigSkillControlData']
        controls_by_id[skill_id] = {
            'assetPath': path, 'localId': '0', 'assetPathId': item['assetPathId'],
            'controlPointer': pointer, 'nativeSkillId': graph.read(pointer + fields['skillId']['offset'], '<i')[0],
            'fps': graph.read(pointer + fields['framePerSecond']['offset'], '<i')[0],
        }

    controls = {}
    elements = {}
    event_counts = Counter()
    unreachable_overrides = 0
    for skill_id in sorted(genes):
        [level] = levels[skill_id]
        native_logic = logic[skill_id]
        assert level['subSkillId'] == skill_id and native_logic['skillLogicType'] == 6
        control, nodes = compiler['control_occurrences'](
            reader, controls_by_id[skill_id], resolve, skill_id,
        )
        assert not control['missingReferences'] and len(control['players']) == 1
        native_control = reader.object(control['source']['controlPointer'], 'ConfigSkillControlData')['fields']
        players = native_control['skillPlayers']
        assert not players[0]['fields']['skillTrackDataPaths']
        hidden = players[0]['fields']['TrackGroupHideData']['fields']['TrackGroupHideMask']
        control['rootOccurrences'] = [
            row for row in control['rootOccurrences']
            if not row['trackMuted'] and (row['trackGroupIndex'] <= 0 or not hidden & (1 << row['trackGroupIndex']))
        ]
        [program] = compiler['compile_action_programs']({
            'kind': 'cn-pet-intake-bundle', 'build': BUILD, 'ownerKey': f'pet-gene:{skill_id}',
            'controls': [control],
        }, nodes.values())['programs']
        assert all(i['opcode'] == 'inject-own' and i['startFrame'] == 0 and i['endFrame'] == 1 and
                   not i['unresolvedFields'] and not i['fields']['removeElementOnEnd']
                   for i in program['instructions']), skill_id
        assert all(i['fields']['directInjectTargetType']['rawValue'] in (0, 1, 2, 3, 4, 5, 7, 16, 21)
                   for i in program['instructions']), skill_id
        [frame_count] = control['players'][0]['frameCountDict']
        assert frame_count['key'] == 0
        roots = [ref for instruction in program['instructions'] for ref in instruction['ownElements']]
        assert all(ref['resolved'] and ref['sourceKey'] in nodes for ref in roots), skill_id
        graph_nodes = {
            key: node for key, node in nodes.items()
            if node['source']['type'].endswith('ElementParams')
        }
        reachable_ids = {node['data']['fields']['elementConfigId'] for node in graph_nodes.values()}
        selected_overrides = []
        for row in sorted(overrides[skill_id], key=lambda row: row['id']):
            assert row['overrideDuration'] == 0
            if row['elementId'] in reachable_ids:
                selected_overrides.append(row)
            else:
                unreachable_overrides += 1
        primitives = sorted({
            ('periodic' if fields['triggerType']['rawValue'] == 0 else f"event-{fields['triggerParam1']}")
            for node in graph_nodes.values() if node['source']['type'] == 'ConfigTTriggerElementParams'
            for fields in [node['data']['fields']]
        }) or ['direct']
        event_counts.update(primitives)
        status = 'fixed-boss-inactive' if skill_id in BLOCKED else (
            'executable' if skill_id in EXECUTABLE else 'pending-runtime')
        reason = BLOCKED.get(skill_id) or ('原生图已编译，完整触发链待验收' if status == 'pending-runtime' else None)
        controls[str(skill_id)] = {
            'geneId': skill_id, 'skillId': skill_id, 'level': 1,
            'bucket': 'B' if skill_id in BLOCKED else 'C' if skill_id in SPECIAL | HYBRID else 'A',
            'skillValidityCondition': native_logic['skillValidityCondition'],
            'logic': {key: native_logic[key] for key in (
                'skillLogicType', 'skillTag', 'targetType', 'spCost', 'coolDown', 'coolDownCount',
                'coolDownDefault', 'selfCDGroup', 'selfCD', 'publicCDGroup', 'publicCD', 'GCD',
            )},
            'nativeControlSource': control['source'], 'fps': control['fps'],
            'frameCount': frame_count['frameCount'], 'formIndex': program['formIndex'],
            'rootOccurrences': control['rootOccurrences'], 'program': program,
            'objectKeys': sorted(graph_nodes), 'levelOverrides': selected_overrides,
            'primitives': primitives, 'executionStatus': status, 'unavailableReason': reason,
            **({'registerWhenInactive': True} if skill_id in REGISTER_WHEN_INACTIVE else {}),
        }
        elements.update(graph_nodes)

    assert sum(len(row['program']['instructions']) for row in controls.values()) == 119
    assert len(elements) == 296
    assert sum(len(row['levelOverrides']) for row in controls.values()) == 196
    assert unreachable_overrides == 12
    assert {bucket: sum(row['bucket'] == bucket for row in controls.values()) for bucket in 'ABC'} == {
        'A': 96, 'B': 11, 'C': 8,
    }
    output.write_text(json.dumps({
        'kind': 'cn-native-pet-gene-skill-graphs', 'schemaVersion': 1,
        'sourceSnapshotId': SNAPSHOT, 'build': BUILD,
        'sources': {'azurConfigSha256': digest(blob), 'vstringPayloadSha256': digest(pool), 'tables': table_hashes},
        'controls': controls, 'elementsByKey': {key: elements[key] for key in sorted(elements)},
        'diagnostics': {'unreachableOverrides': unreachable_overrides, 'primitives': dict(sorted(event_counts.items()))},
    }, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    output.with_name('cn3217420PetGeneSkillStatus.json').write_text(json.dumps({
        'kind': 'cn-pet-gene-skill-status', 'schemaVersion': 1, 'sourceSnapshotId': SNAPSHOT,
        'entries': {key: {
            'status': row['executionStatus'], 'reason': row['unavailableReason'],
        } for key, row in controls.items()},
    }, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(controls)} controls, {len(elements)} elements, SHA-256 {digest(output.read_bytes())}')


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tables-delivery', type=Path, default=DEFAULT_TABLES)
    parser.add_argument('--out', type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    build(args.tables_delivery, args.out)


if __name__ == '__main__':
    main()
