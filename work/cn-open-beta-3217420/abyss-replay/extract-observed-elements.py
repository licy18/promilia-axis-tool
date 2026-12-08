"""Project observed native property and damage definitions from the audited CN sources."""
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
NATIVE = ROOT / 'work/cn-open-beta-3217420'
TABLES = Path(r'C:\PC2\Codex\AzPr\work\cn-pc-3217420-knowledge-20261124\stage\Assets\ResourcesAssets\Config\NewTable')
VSTRINGS = Path(r'C:\Codex\AzPr Extractor\work\cn-pc-3217420-text-tables\native\decoded\vstring_vstring.bin')
sys.path.insert(0, str(ROOT / 'scripts'))
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields


def read(path):
    return json.loads(path.read_bytes())


def tables(name):
    return read(TABLES / f'{name}.json')['rows']


def main(paths, output):
    observed = set()
    skills = set()
    for path in paths:
        for row in read(path)['timeline']:
            if row['kind'] == 'element_info':
                buff = row['expanded'].get('buff') or {}
                if buff.get('cfg_id'):
                    observed.add(buff['cfg_id'])
                if buff.get('from_type') == 1 and buff.get('from_params'):
                    skills.add(buff['from_params'])
            elif row['kind'] == 'hurt_info':
                if row.get('damageElementConfigId'):
                    observed.add(row['damageElementConfigId'])
                if row['expanded'].get('skill_id'):
                    skills.add(row['expanded']['skill_id'])

    config = (NATIVE / 'combat-containers/azurconfig.bin').read_bytes()
    layout = read(NATIVE / 'managed-layout-runtime-stacks.json')
    assert layout['build'] == '3217420'
    graph = AzurObjects(config, VStrings(VSTRINGS.read_bytes()[4120:]))
    reader = NativeFields(graph, layout['types'], layout['readers'], layout['enums'])
    elements = {}
    class_counts = Counter()
    for node in graph.by_key.values():
        if node['localId'] != 0:
            continue
        path = graph.strings.get(node['assetPathId']) or ''
        match = re.search(r'/Battle/Element/Assets/ast_(\d+)\.asset$', path)
        if not match or int(match[1]) not in observed:
            continue
        element_id = int(match[1])
        class_counts[node['type']] += 1
        if node['type'] not in ('ConfigTChangePropertyElementParams', 'ConfigTDamageElementParams',
                                'ConfigTDotDamageElementParams'):
            continue
        fields = reader.object(node['pointer'], node['type'])['fields']
        assert fields['elementConfigId'] == element_id and element_id not in elements
        names = {'elementConfigId', 'elementNameVS', 'types', 'formulaParams', 'snapshot'}
        if node['type'] == 'ConfigTChangePropertyElementParams':
            names.update(('attributeID', 'calculateType', 'changeType', 'checkType', 'defaultPropertyTags',
                          'defaultConditions', 'changePeopertyConditionArrayDatas', 'specialPropertyType',
                          'time', 'frequency', 'frequencyType', 'combineType', 'combineNumber'))
        else:
            names.update(('damageType', 'damageSourceType', 'damageElementalType', 'elementCalFactor',
                          'armerPenetration', 'minimunHpValue', 'isLasting', 'mercy', 'hideDamage', 'weakBreakDamageRate'))
        elements[element_id] = {'source': {'assetPath': path, 'localId': '0', 'type': node['type']},
                                'data': {'fields': {k: fields[k] for k in sorted(names & fields.keys())}}}

    def formula_ids(node):
        fields = node['data']['fields']
        values = fields['formulaParams']['fields']
        return {values['function_1'], values['function_2']} | {
            item['fields']['changeProperty']['fields']['functionId']
            for item in fields.get('changePeopertyConditionArrayDatas', [])
        }

    required = set().union(*(formula_ids(node) for node in elements.values()))
    [native_formula] = [x['data']['array'] for x in read(NATIVE / 'native-formula-objects.json')['objects']
                        if 'array' in x['data']]
    formulas = [dict(row, build='3217420') for row in native_formula if row['id'] in required]
    parents = {row['id']: row['parentSkill'] for row in tables('skill') if row['id'] in skills}
    overrides = [row for row in tables('skillsub_ele_value') if row['elementId'] in elements and row['skillId'] in skills]
    enemy_ids = {310295, 310012, 310032, 310439, 310787, 310022, 310788, 310023, 300071, 310087, 310052, 310120}
    enemy_elements = {row['id']: [int(value) for value in row['element'].split('|') if value]
                      for row in tables('enemy') if row['id'] in enemy_ids}
    restraint = {row['id']: {int(k): int(v) for k, v in (token.split('#') for token in row['restraint'].split('|'))}
                 for row in tables('element_type')}
    source = {'sourceSnapshotId': 'cn-pc-3217420-planning', 'build': '3217420',
              'azurConfigSha256': hashlib.sha256(config).hexdigest(),
              'elements': elements, 'formulas': formulas, 'overrides': overrides, 'skillParents': parents,
              'enemyElements': enemy_elements, 'restraint': restraint}
    output.write_text(json.dumps(source, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(json.dumps({'observedIds': len(observed), 'representedIds': len(elements),
                      'formulas': len(formulas), 'overrides': len(overrides), 'nativeTypes': class_counts}))


if __name__ == '__main__':
    main([Path(path) for path in sys.argv[1:-1]], Path(sys.argv[-1]))
