"""从当前已解码来源导出全角色每级定弦、初始元素和公式依赖，不认证运行时。"""
import argparse
import copy
import importlib.util
import json
import re
from collections import Counter
from pathlib import Path

from client.hero_bundle import supplement_vectors
from client.native_layer_dependencies import collect_layer_dependency_closure


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def ids(value):
    if not isinstance(value, str):
        raise ValueError('定弦ID列表不是来源字符串')
    parts = value.split('|') if value else []
    if any(not re.fullmatch(r'[1-9]\d*', part) for part in parts):
        raise ValueError('定弦ID列表无法按来源解析')
    return [int(part) for part in parts]


def stages_for(hero_id, tables):
    """gradeSkill已是本级完整列表，永久属性解锁累计由运行时另行处理。"""
    result = []
    for grade in range(7):
        rows = [row for row in tables['hero_grade'] if row['heroId'] == hero_id and row['grade'] == grade]
        if len(rows) != 1:
            raise ValueError(f'角色{hero_id}定弦{grade}来源缺失或重复')
        row = rows[0]
        effects = []
        for effect_id in ids(row['mainSkill']):
            found = [effect for effect in tables['hero_grade_effect'] if effect['id'] == effect_id and effect['heroId'] == hero_id]
            if len(found) != 1:
                raise ValueError('定弦效果映射缺失、重复或属于其它角色')
            effects.extend(found)
        roots = []
        replacements = {}
        for effect in effects:
            roots.extend(ids(effect['gradeSkill']))
            for token in effect['switchSkill'].split('|') if effect['switchSkill'] else []:
                if not re.fullmatch(r'[1-9]\d*#[1-9]\d*', token):
                    raise ValueError('定弦技能替换不是明确的源ID对')
                old, new = map(int, token.split('#'))
                if old in replacements and replacements[old] != new:
                    raise ValueError('定弦技能替换有冲突')
                replacements[old] = new
        result.append({'grade': grade, 'gradeRowId': row['id'], 'effectRowIds': [effect['id'] for effect in effects],
                       'initialElementIds': list(dict.fromkeys(roots)),
                       'skillReplacements': [{'sourceSkillId': old, 'targetSkillId': new} for old, new in replacements.items()]})
    return result


def references(value):
    if isinstance(value, dict):
        if value.get('assetPath') and value.get('localId') is not None and not value.get('null'):
            yield f'{value["assetPath"]}|{value["localId"]}'
        for child in value.values():
            yield from references(child)
    elif isinstance(value, list):
        for child in value:
            yield from references(child)


def formula_ids(value):
    if isinstance(value, dict):
        for name, child in value.items():
            if re.fullmatch(r'function_\d+', name) and type(child) is int and child > 0:
                yield child
            else:
                yield from formula_ids(child)
    elif isinstance(value, list):
        for child in value:
            yield from formula_ids(child)


def preserves_decoded_values(previous, current):
    """递归比较已解码值；issues是可减少的解析诊断，不是客户端字段。"""
    if isinstance(previous, dict) and isinstance(current, dict):
        return all(name == 'issues' or name in current and preserves_decoded_values(value, current[name])
                   for name, value in previous.items())
    if isinstance(previous, list) and isinstance(current, list):
        return len(previous) == len(current) and all(preserves_decoded_values(a, b) for a, b in zip(previous, current))
    return type(previous) is type(current) and previous == current


def collect_grade_source(hero, catalog, runtime, context, formulas, module):
    hero_id = hero['characterId']
    stages = stages_for(hero_id, catalog['tables'])
    roots = list(dict.fromkeys(root for stage in stages for root in stage['initialElementIds']))
    selected = {}
    issues = []

    def include(node):
        key = f'{node["source"]["assetPath"]}|{node["source"]["localId"]}'
        if key in selected:
            return
        node = copy.deepcopy(node)
        node['key'] = key
        supplement_vectors(node, context['reader'])
        selected[key] = node
        for ref in references(node['data']):
            if ref in context['by_key']:
                include(context['by_key'][ref])
            elif ref.startswith('Assets/ResourcesAssets/Config/Battle/Element/'):
                issues.append({'sourceKey': key, 'reference': ref, 'reason': 'grade-element-reference-missing'})

    for root in roots:
        candidates = context['elements'].get(root, [])
        resolved = module.resolve_native_element_id(root, [node['source'] for node in candidates])
        if resolved['status'] != 'unique':
            issues.append({'elementId': root, 'reason': 'grade-default-element-source-missing-or-ambiguous', 'resolution': resolved})
            continue
        selected_source = resolved['sources'][0]
        include(context['by_key'][f'{selected_source["assetPath"]}|{selected_source["localId"]}'])
    closure = collect_layer_dependency_closure([], list(selected.values()), formulas, context['elements'], context['by_key'],
                                             supplement=lambda node: supplement_vectors(node, context['reader']))
    issues.extend(closure['issues'])
    needed = set(formula_ids([node['data'] for node in closure['objects']]))
    formula_sources = []
    for formula_id in sorted(needed):
        matches = [formula for formula in formulas if formula['id'] == formula_id]
        if len(matches) != 1:
            issues.append({'formulaId': formula_id, 'reason': 'grade-formula-source-missing-or-ambiguous'})
        else:
            formula_sources.extend(matches)
    known = {node['key']: node for node in runtime['objects']}
    changed = []
    for node in closure['objects']:
        old = known.get(node['key'])
        if old and not preserves_decoded_values(old['data']['fields'], node['data']['fields']):
            changed.append(node['key'])
    if changed:
        issues.append({'reason': 'existing-role-fields-differ', 'sourceKeys': changed})
    skills = {skill['skillId'] for skill in runtime['bundle']['skills']}
    for stage in stages:
        for replacement in stage['skillReplacements']:
            if not {replacement['sourceSkillId'], replacement['targetSkillId']} <= skills:
                issues.append({'grade': stage['grade'], 'reason': 'grade-switch-skill-bundle-missing', **replacement})
    return {'kind': 'cn-character-grade-source', 'sourceSnapshotId': runtime['sourceSnapshotId'], 'build': runtime['bundle']['build'],
            'ownerKey': runtime['bundle']['ownerKey'], 'catalogOriginalSnapshotId': catalog['sourceSnapshotId'], 'stages': stages,
            'gradeRows': [row for row in catalog['tables']['hero_grade'] if row['heroId'] == hero_id],
            'effectRows': [row for row in catalog['tables']['hero_grade_effect'] if row['heroId'] == hero_id],
            'objects': closure['objects'], 'formulas': formula_sources, 'layerDependencies': closure['queries'], 'issues': issues,
            'sourceOnly': True, 'initializationPolicy': 'current-grade-declared-list-once-reference', 'wholeCharacterAccepted': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path('work/cb3-cn-0306'))
    parser.add_argument('--schema', type=Path, default=Path('work/cn-all-characters/misa-summon/object-schema-current-supplement.json'))
    parser.add_argument('--catalog', type=Path, default=Path('src/data/cnCharacterCultivationCatalog.json'))
    parser.add_argument('--roster', type=Path, default=Path('src/data/cnPlayablePlanningRoster.json'))
    parser.add_argument('--runtime-data', type=Path, default=Path('src/data/generated/cn-character-sources'))
    parser.add_argument('--out', type=Path, default=Path('work/cn-all-characters/grades/generated'))
    parser.add_argument('--decoded', type=Path, help='实际使用的当前客户端已解码MMap目录')
    parser.add_argument('--characters', help='仅重导指定角色ID，逗号分隔')
    args = parser.parse_args()
    spec = importlib.util.spec_from_file_location('grade_native_context', Path(__file__).with_name('client-hero-bullets.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    context = module.create_context(args.root, args.schema, decoded_root=args.decoded)
    roster, catalog = read(args.roster), read(args.catalog)
    selected={int(value) for value in args.characters.split(',')} if args.characters else None
    if selected is not None and (not selected or not selected <= {hero['characterId'] for hero in roster['characters']}):
        raise ValueError('指定角色不属于当前可玩目录')
    formulas = read(args.root / 'source-contracts-2160028-v5/formulas.json')
    records = []
    args.out.mkdir(parents=True, exist_ok=True)
    for hero in roster['characters']:
        if selected is not None and hero['characterId'] not in selected:continue
        runtime = read(args.runtime_data / f'cnCharacterSource_{hero["characterId"]}.json')
        if runtime['sourceSnapshotId'] != roster['sourceSnapshotId'] or runtime['bundle']['hero']['id'] != hero['characterId']:
            raise ValueError('角色缓存、目录与当前来源不一致')
        result = collect_grade_source(hero, catalog, runtime, context, formulas, module)
        output = args.out / f'hero-{hero["characterId"]}' / 'grade-source.json'
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        record = {'characterId': hero['characterId'], 'initialRoots': len({root for stage in result['stages'] for root in stage['initialElementIds']}),
                  'objects': len(result['objects']), 'formulas': len(result['formulas']), 'types': dict(Counter(node['source']['type'] for node in result['objects'])),
                  'issues': result['issues'], 'sourceOnly': True}
        records.append(record)
        print(json.dumps(record, ensure_ascii=False), flush=True)
        (args.out / 'report.json').write_text(json.dumps({'sourceSnapshotId': roster['sourceSnapshotId'], 'records': records,
            'sourceOnly': True, 'wholeRosterAccepted': False}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
