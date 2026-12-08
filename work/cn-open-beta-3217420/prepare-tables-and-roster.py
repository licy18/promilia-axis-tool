"""Prepare the public-beta table inputs, exact skill text joins and roster."""

import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path


REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / 'scripts'))
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings, native_table_directories, parse_fixed_lrgb
from client.playable_roster import compile_playable_roster
from client.semantic import read_json, write_json
from client.skill_text import compile_skill_texts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--intake', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    options = parser.parse_args()
    receipt = read_json(options.intake)
    build = receipt['dataBuild']
    if build != '3217420' or receipt['vstring']['build'] != build:
        raise ValueError('Public-beta tables require this installed combat intake')
    out = options.out.resolve()
    out.mkdir(parents=True, exist_ok=False)
    source = read_json(Path(receipt['vstring']['receipt']))
    pool = Path(receipt['vstring']['path'])
    tables = pool.with_name('table_data.bin')
    raw_tables = tables.read_bytes()
    if source['packageVersion'] != build or hashlib.sha256(raw_tables).hexdigest() != source['tableData']['decodedSha256']:
        raise ValueError('The previously validated decoded table container was changed')
    data = raw_tables[4120:]
    strings = VStrings(pool.read_bytes()[4120:])
    directories = native_table_directories(data)
    config = {'hero', 'skill', 'skill_level', 'hero_rank', 'element_formula', 'game', 'skillsub_logic',
        'skillsub_ele_value', 'unit', 'unit_collider', 'unit_collider_runtime', 'pet', 'formation'}
    for name in ('cnCharacterCultivationCatalog', 'cnPlanningLoadoutCatalog'):
        config.update(read_json(REPO / 'src/data' / f'{name}.json')['tables'])
    language = {'hero', 'skill', 'skill_level', 'accessory', 'accessory_set', 'accessory_quality',
        'soulessence', 'skill_entry', 'battle_info', 'pet'}
    assets = out / 'Assets'
    config_rel = Path('ResourcesAssets/Config/NewTable')
    language_rel = Path('ResourcesLang/chs/Table')
    summaries, docs = {}, {}
    for entries, required, subdir, locale in ((directories['config'], config, config_rel, None),
            (directories['languages']['chs'], language, language_rel, 'chs')):
        missing = required - {entry['name'] for entry in entries}
        if missing:
            raise ValueError(f'Selected public-beta tables missing: {sorted(missing)}')
        for entry in entries:
            name = entry['name']
            if name not in required:
                continue
            key = name if locale is None else f'lang_{name}'
            start = entry['offset'] + 4
            document = parse_fixed_lrgb(data[start:start + entry['length']], strings)
            document['source'] = {'build': build, 'table': name, 'directory': 'native-table-data',
                'language': locale, 'physicalOffset': entry['offset'] + 4120,
                'container': str(tables), 'strings': str(pool)}
            path = subdir / (key + '.json')
            write_json(assets / path, document)
            docs[key] = document
            old = REPO / 'work/cb3-cn-2302423/tables/Assets' / path
            old_rows = read_json(old)['rows'] if old.is_file() else None
            summaries[key] = {'rows': document['rowCount'], 'threeTestRows': len(old_rows) if old_rows is not None else None,
                'sameRowsAs2302423': document['rows'] == old_rows}

    [config_record] = [row for row in receipt['decoded'] if row['assetPath'].endswith('/azurconfig.bytes')]
    graph = AzurObjects(Path(config_record['output']).read_bytes(), strings)
    controls, inconsistent = {}, []
    for item in graph.by_key.values():
        if item['type'] != 'ConfigSkillControlConfig':
            continue
        path = strings.get(item['assetPathId'])
        match = re.search(r'/skill_control_([1-9]\d*)\.asset$', path or '', re.IGNORECASE)
        if not match:
            continue
        # Current managed getters, independently extracted from Assembly-CSharp.
        data_pointer = graph.read(item['pointer'] + 8, '<I')[0]
        skill_id, fps = graph.read(data_pointer + 4, '<ii')
        if skill_id != int(match[1]) or fps <= 0:
            inconsistent.append({'assetPath': path, 'skillId': skill_id, 'fps': fps})
            continue
        controls.setdefault(skill_id, []).append({'assetPath': path, 'fps': fps,
            'localId': str(item['localId']), 'configPointer': item['pointer'], 'controlPointer': data_pointer})
    profile = {'id': 'cn-pc-3217420-planning', 'rulesetId': 'cn-pc-1.0.0.30', 'dataBuild': build, 'mechanicsBuild': build,
        'packageBuilds': {row['name']: row['build'] for row in receipt['packages']},
        'controlLookup': {'policy': 'indexed-native-control-asset',
            'evidence': 'ConfigSkillControlConfig.skillControlData; ConfigSkillControlData.skillId'}}
    roster = compile_playable_roster(docs, profile, {skill for skill, matches in controls.items() if len(matches) == 1})
    roster['defaultCharacterId'] = 101010
    texts = compile_skill_texts(out)
    input_pairs = {(action['skillId'], action['sourceLevelRowId'], 1) for hero in roster['characters'] for action in hero['actions']}
    primary = [row for row in texts['rows'] if (row['skillId'], row['rowId'], row['level']) in input_pairs]
    write_json(out / 'profile.json', profile)
    write_json(out / 'roster.json', roster)
    write_json(out / 'skill-texts.json', texts)
    write_json(out / 'input-controls.json', {str(skill_id): controls.get(skill_id, []) for skill_id, _, _ in sorted(input_pairs)})
    report = {'dataBuild': build, 'sourceSnapshotId': profile['id'], 'tables': summaries,
        'directoryVersion': graph.version, 'directoryTypes': len(graph.types), 'objects': len(graph.by_key),
        'controlsByExactSkillId': len(controls), 'controlSourceInconsistencies': inconsistent,
        'ambiguousControlIds': sorted(skill for skill, matches in controls.items() if len(matches) != 1),
        'skillTextRows': texts['rowCount'], 'inputTextRows': len(primary),
        'inputTextIssues': dict(Counter(issue['code'] for issue in texts['issues']
            if (issue['skillId'], issue['rowId'], issue['level']) in input_pairs)),
        'roster': roster['summary'], 'runtimeReady': False}
    write_json(out / 'report.json', report)
    print(json.dumps({key: value for key, value in report.items() if key not in ('tables', 'controlSourceInconsistencies', 'ambiguousControlIds')}, ensure_ascii=False))


if __name__ == '__main__':
    main()
