"""Extract the small Abyss rule comparison from the installed CN client."""
import json
from pathlib import Path
import sys
import struct


HERE = Path(__file__).resolve().parent
EXTRACTOR = Path(r'C:\Codex\AzPr Extractor\work\cn-pc-3217420-text-tables')
SNAPSHOT = Path(r'C:\PC2\Codex\AzPr\work\cn-pc-3217420-knowledge-20261124\stage\Assets')
sys.path.insert(0, str(EXTRACTOR))
import export
from export_mmap_tables import parse_table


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


def pick(rows, ids, key='id'):
    return [row for row in rows if int(row[key]) in ids]


def main():
    export.BUILD = '3371141'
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

    rows_to_compare = {
        'abbys_level': ({20002, 20003}, 'id'),
        'abbys_buff': ({1020002, 1020003}, 'id'),
        'dungeon': ({34850, 34860, 34870, 34880}, 'id'),
        'dungeon_scene': ({6814, 6815, 6816, 6817}, 'id'),
        'battle_info': ({5, 1, 3, 201, 221, 229, 230, 234}, 'attrVal'),
        'enemy': ({310012, 310032, 310295, 310439, 310787, 310022, 310788, 310023, 300071, 310087, 310052, 310120}, 'id'),
        'enemy_pack': ({20000001, 20001022, 20001009, 20000204, 20000240, 20000088,
                         20001114, 20000008, 20000094, 20000024, 20000128, 20000037}, 'id'),
        'element_type': (set(range(10)), 'id'),
    }
    result = {}
    for name, (ids, key) in rows_to_compare.items():
        current = pick(read_rows(data, config, name, strings), ids, key)
        base = json.loads((SNAPSHOT / 'ResourcesAssets/Config/NewTable' / f'{name}.json').read_text(encoding='utf-8-sig'))
        old = pick(base['rows'], ids, key)
        result[name] = {'current': current, 'unchanged': current == old}
        if current != old:
            result[name]['previous'] = old

    texts = pick(read_rows(data, chs, 'abbys_buff', strings), {int(buff[field])
        for buff in result['abbys_buff']['current'] for field in ('name', 'simpleDesc1', 'simpleDesc2')})
    entries = {row['id']: row for row in result['enemy']['current']}
    units = {row['id']: row for row in read_rows(data, config, 'unit_property', strings)}
    templates = {row['id']: row for row in read_rows(data, config, 'template_value', strings)}
    attack_by_pack = {}
    for pack in result['enemy_pack']['current']:
        enemy = entries[pack['enemyId']]
        unit = units[pack['propertyId'] or enemy['propertyId']]
        base_template_id = unit['baseAttributeId']
        level = 65 if pack['id'] in {20000001, 20001022, 20001009, 20000204} else 68
        growth_template_id = (3000 + (pack['templateID'] or enemy['enemyType'])) * 1000 + level
        attack = [int(next(token.split('#')[1] for token in templates[template_id]['baseAttribute'].split('|')
                           if token.startswith('1#'))) for template_id in (base_template_id, growth_template_id)]
        attack_by_pack[pack['id']] = {'level': level, 'templateIds': [base_template_id, growth_template_id], 'attack': attack}
    observed_path = HERE.parents[2] / 'src/data/cn3217420ObservedElements.json'
    observed = json.loads(observed_path.read_bytes())
    identities = {(row['elementId'], row['skillId'], row['level']) for row in observed['overrides']}
    current_overrides = [row for row in read_rows(data, config, 'skillsub_ele_value', strings)
                         if (row['elementId'], row['skillId'], row['level']) in identities]
    def content(rows):
        return {(row['elementId'], row['skillId'], row['level']):
                (sorted(token for token in row['valueParam'].split('|') if token), row['overrideDuration']) for row in rows}
    old_content, current_content = content(observed['overrides']), content(current_overrides)
    differences = [{'elementId': key[0], 'skillId': key[1], 'level': key[2],
                    'previous': old_content.get(key), 'current': current_content.get(key)}
                   for key in sorted(identities) if old_content.get(key) != current_content.get(key)]
    override_crosscheck = {'count': len(current_overrides), 'sameContent': not differences,
                           'differenceCount': len(differences), 'differences': differences}
    output = {'build': export.BUILD, 'provenance': source, 'vstring': pool_source,
              'tables': result, 'buffTexts': texts, 'attackByPack': attack_by_pack, 'observedSkillOverrides': override_crosscheck}
    (HERE / 'source-rules.json').write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({name: {'rows': len(entry['current']), 'unchanged': entry['unchanged']}
                      for name, entry in result.items()}, ensure_ascii=False))
    print(json.dumps({'language': texts, 'attackByPack': attack_by_pack,
        'observedSkillOverrides': {k: v for k, v in override_crosscheck.items() if k != 'differences'}}, ensure_ascii=False))


if __name__ == '__main__':
    main()
