"""批量编译当前可用角色的来源程序；共用解码缓存，不复制角色计算规则。"""
import argparse
import collections
import gzip
import json
import re
import sys
from pathlib import Path
from client.hero_bundle import compile_hero_bundle, bind_occurrence_forms, bind_damage_levels, bind_effective_damage_levels, bind_hero_unit, supplement_vectors,collect_native_program_element_keys
from client.hero_action_program import compile_action_programs
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def build(root, tables, roster_path, out):
    roster = read(roster_path)
    current_assets, cached_assets = tables / 'Assets', root / 'tables-2160028-native-language/Assets'
    cultivation = read(root / 'native-cultivation.json')
    # Check only the dependencies actually consumed here. This is a content
    # reuse observation, not a HEAD/hash admission or repeated authority gate.
    dependency_paths = [Path('ResourcesAssets/Config/NewTable') / (name + '.json')
        for name in dict.fromkeys([*cultivation['tables'], 'skillsub_ele_value', 'unit', 'unit_collider'])]
    dependency_paths += [Path('ResourcesLang/chs/Table') / (f'lang_{name}.json') for name in ('hero', 'skill', 'skill_level')]
    observations = []
    for relative in dependency_paths:
        old, new = read(cached_assets / relative), read(current_assets / relative)
        same = old['rows'] == new['rows'] and old['fields'] == new['fields']
        observations.append({'table': relative.as_posix(), 'sameRowsAndFields': same, 'rowCount': len(new['rows']),
            'cacheBuild': str(old['source']['build']), 'tableBuild': str(new['source']['build'])})
        if not same:
            raise ValueError('所需来源表已改变，需重编对应绑定：' + str(relative))
    write(out / 'dependency-reuse.json', {'sourceSnapshotId': roster['sourceSnapshotId'],
        'observations': observations, 'allConsumedDependenciesIdentical': True})
    controls = read(root / 'source-contracts-2160028-v5/controls.json')
    native = root / 'native-controls-2160028-v2'
    native_files = {r['skillId']: r['output'] for r in read(native / 'report.json')['records']}
    texts = read(root / 'skill-text-preview.json')
    overrides = read(cached_assets / 'ResourcesAssets/Config/NewTable/skillsub_ele_value.json')['rows']
    units = read(cached_assets / 'ResourcesAssets/Config/NewTable/unit.json')['rows']
    colliders = read(cached_assets / 'ResourcesAssets/Config/NewTable/unit_collider.json')['rows']
    # Newly consumed current rows are not reused from the historical cache;
    # a changed runtime capsule must not be rejected by that reuse comparison.
    runtime_colliders = read(current_assets / 'ResourcesAssets/Config/NewTable/unit_collider_runtime.json')['rows']
    objects = {}
    with gzip.open(root / 'source-contracts-2160028-v5/objects.jsonl.gz', 'rt', encoding='utf-8') as stream:
        for line in stream:
            node = json.loads(line)
            if node['key'] in objects:
                raise ValueError('来源对象复合身份重复')
            objects[node['key']] = node
    schema=read(root/'object-schema-v9.json')['types']
    decoded=root/'decoded-2160028-v2'
    graph=AzurObjects(next(decoded.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(decoded.glob('*vstring_vstring*')).read_bytes()))
    reader=NativeFields(graph,schema,{'int':[0x33f0190,0x6a6c680],'uint':[0x33f06b0,0x6a6d760],
        'bool':[0x33efc60,0x6a6ac30],'float':[0x33f0510,0x6a6d440],'long':[0x33f0260,0x6a6c9a0],
        'VString':[0x33f09b0,0x6a6c680],'array':0x6a6a690,'pointer':[0x33f0370,0x6a6c680],
        'UObjectId':0x33f0880,'MyFloat':0x6a6cef0,'MyVector3':0x6a6d0a0,'Vector3':0x6a6e7b0,
        'Vector3IntSize':12,'MyCurveKeyframeSize':32,'ConfigKeyframeSize':32,'Int64EnumTypes':['EEntityTypeFilter']},
        re.findall(r'(?:public|private|internal) enum ([\w.]+)',(root/'code/dump/dump.cs').read_text(encoding='utf-8')))
    supplemented=set()
    records = []
    for hero in roster['characters']:
        hero_id = hero['characterId']
        try:
            owner = read(root / 'source-contracts-2160028-v5/owners' / f'hero-{hero_id}.json')
            bundle = compile_hero_bundle(owner, cultivation, texts, controls)
            if bundle['hero']['isUsable'] != 1 or bundle['name'] != hero['name']:
                raise ValueError('角色资格/名称与当前原表不一致')
            for control in bundle['controls']:
                control['rootOccurrences'] = bind_occurrence_forms(read(native / native_files[control['skillId']]), control['rootOccurrences'])
            bundle['unitBinding'] = bind_hero_unit(bundle['hero'], units, colliders, runtime_colliders)
            index = {c['skillId']: c for c in bundle['controls']}
            bind_effective_damage_levels(bundle['skills'], cultivation['tables'], index, overrides)
            for skill in bundle['skills']:
                for level in skill['levels']:
                    control = index.get(level['controlId'])
                    if control:
                        level['damageBindings'] = bind_damage_levels(control, skill['skillId'], level['sourceRow']['level'], overrides)
            keys = {key for c in bundle['controls'] for key in c['objectKeys']}
            keys,numeric_refs=collect_native_program_element_keys(keys,objects)
            selected = [objects[key] for key in sorted(keys) if key in objects]
            bundle['numericElementReferences']=numeric_refs
            added=0
            for node in selected:
                if node['key'] not in supplemented:
                    added+=supplement_vectors(node,reader)
                    supplemented.add(node['key'])
            bundle['fieldSupplement']={'schema':(root/'object-schema-v9.json').as_posix(),'newFieldsThisBatch':added}
            bundle['missingObjectKeys'] = sorted(keys - objects.keys())
            bundle['sourceSnapshotId'] = roster['sourceSnapshotId']
            bundle['dataBuild'] = roster['dataBuild']
            bundle['sourceDataReuse'] = {'cacheBuild': bundle['build'], 'tableDataBuild': roster['cacheDataBuild'],
                'observation': '../dependency-reuse.json', 'runtimeReady': False}
            bundle['secondPassive'] = hero['secondPassive']
            programs = compile_action_programs(bundle, selected)
            programs.update(sourceSnapshotId=roster['sourceSnapshotId'], dataBuild=roster['dataBuild'])
            target = out / f'hero-{hero_id}'
            write(target / 'intake.json', bundle)
            write(target / 'action-programs.json', programs)
            with gzip.open(target / 'objects.jsonl.gz', 'wt', encoding='utf-8') as stream:
                for node in selected:
                    stream.write(json.dumps(node, ensure_ascii=False, separators=(',', ':')) + '\n')
            behavior_counts = collections.Counter(i['behaviorType'] for p in programs['programs'] for i in p['instructions'])
            record = {'characterId': hero_id, 'name': hero['name'], 'status': 'source-programs-compiled',
                'directory': target.as_posix(), **bundle['summary'], **programs['summary'],
                'objectCount': len(selected), 'missingObjectCount': len(bundle['missingObjectKeys']),
                'sourceIssues': bundle['issues'], 'behaviorCounts': dict(behavior_counts), 'runtimeIntegrated': False}
        except Exception as error:
            record = {'characterId': hero_id, 'name': hero['name'], 'status': 'source-compile-failed', 'error': str(error), 'runtimeIntegrated': False}
        records.append(record)
        print(json.dumps({k: record[k] for k in ('characterId', 'name', 'status')} | {'programCount': record.get('programCount'), 'error': record.get('error')}, ensure_ascii=False), flush=True)
        write(out / 'report.json', {'sourceSnapshotId': roster['sourceSnapshotId'], 'expectedCharacterCount': len(roster['characters']),
            'records': records, 'sourceCompiledCount': sum(r['status'] == 'source-programs-compiled' for r in records),
            'runtimeIntegratedCount': 0, 'wholeRosterAccepted': False})
    if any(r['status'] != 'source-programs-compiled' for r in records):
        raise ValueError('部分角色来源编译失败，报告保留具体原因')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path('work/cb3-cn-0306'))
    parser.add_argument('--tables', type=Path, default=Path('work/cb3-cn-2302423/tables'))
    parser.add_argument('--roster', type=Path, default=Path('work/cn-all-characters/roster.json'))
    parser.add_argument('--out', type=Path, default=Path('work/cn-all-characters/source'))
    args = parser.parse_args()
    build(args.root, args.tables, args.roster, args.out)
