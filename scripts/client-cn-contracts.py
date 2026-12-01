"""Batch current native owner/control/effect source contracts; no legacy fallback.

This is a source compiler. Unresolved dispatch/timing is reported, never promoted
to an executable hit merely because an effect can be reached in the graph.
"""
import argparse
import collections
import gzip
import json
from pathlib import Path
from client.formula_ast import compile_formula, FormulaSyntaxError


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def refs(value):
    if isinstance(value, dict):
        if 'localId' in value and 'assetPath' in value:
            if not value.get('null'):
                yield value['assetPath'] + '|' + str(value['localId'])
        else:
            for child in value.values():
                yield from refs(child)
    elif isinstance(value, list):
        for child in value:
            yield from refs(child)


def compile_contracts(root, output):
    tables = root / 'tables-2160028-native-language'
    controls = root / 'native-controls-2160028-v2'
    owners = root / 'owner-entries-2160028-native-language'
    behavior = root / 'behavior-graph-2160028-v5'
    effects = root / 'native-effects-2160028-v6'
    for directory in (tables, controls, owners, behavior, effects):
        if str(read(directory / 'report.json')['build']) != '2160028':
            raise ValueError(f'current build mismatch: {directory}')
    if output.exists():
        raise ValueError('output must be new; preserve previous source contracts')
    objects = {}
    source_keys = {}
    for path in (behavior / 'behaviors.jsonl.gz', effects / 'effects.jsonl.gz'):
        with gzip.open(path, 'rt', encoding='utf-8') as stream:
            for line in stream:
                obj = json.loads(line)
                source = obj['source']
                key = source['assetPath'] + '|' + source['localId']
                if key in objects and objects[key] != obj:
                    raise ValueError(f'ambiguous composite identity: {key}')
                objects[key] = obj
                source_keys[(source['localId'], source['assetPathId'])] = key
    edges = {key: sorted(set(refs(obj['data']))) for key, obj in objects.items()}
    occurrences = collections.defaultdict(list)
    with gzip.open(behavior / 'occurrences.jsonl.gz', 'rt', encoding='utf-8') as stream:
        for line in stream:
            occurrence = json.loads(line)
            occurrence['sourceKey'] = source_keys.get(tuple(occurrence['objectKey']))
            occurrences[occurrence['controlId']].append(occurrence)
    table_dir = tables / 'Assets/ResourcesAssets/Config/NewTable'
    formula_rows = read(table_dir / 'element_formula.json')['rows']
    native_formula_root = root / 'current-formula-native'
    native_formula_report = read(native_formula_root / 'report.json')
    if str(native_formula_report['build']) != '2160028':
        raise ValueError('native formula program build mismatch')
    native_formula_objects = read(native_formula_root / 'objects.json')
    if len(native_formula_objects) != 1:
        raise ValueError('ambiguous current formula configuration')
    native_formula_rows = native_formula_objects[0]['data']['array']
    native_formulas = {r['id']: r for r in native_formula_rows}
    if len(native_formulas) != len(native_formula_rows):
        raise ValueError('duplicate native formula ID')
    for row in formula_rows:
        try:
            row['compilation'] = compile_formula(row['functionOutput'])
        except FormulaSyntaxError as error:
            row['compilation'] = {'syntaxReady': False, 'runtimeReady': False, 'error': str(error)}
        row['nativeProgram'] = native_formulas.get(row['id'])
        row['nativeProgramReady'] = row['id'] in native_formulas
    formulas = {row['id']: row for row in formula_rows}
    control_contracts = {}
    for record in read(controls / 'report.json')['records']:
        control_id = record['skillId']
        source = read(controls / record['output'])
        roots = occurrences[control_id]
        reached, missing = set(), set()
        pending = [o['sourceKey'] for o in roots if o['sourceKey']]
        while pending:
            key = pending.pop()
            if key in reached or key in missing:
                continue
            if key not in objects:
                missing.add(key)
                continue
            reached.add(key)
            pending.extend(edges[key])
        leaves = []
        for key in sorted(reached):
            obj = objects[key]
            if obj['source']['type'] != 'ConfigTDamageElementParams':
                continue
            fields = obj['data']['fields']
            params = fields.get('formulaParams', {}).get('fields', {})
            formula_ids = [params.get('function_1'), params.get('function_2'), fields.get('function_3')]
            leaves.append({'sourceKey': key, 'elementId': fields.get('elementConfigId'),
                           'formulaIds': formula_ids,
                           'missingFormulaIds': [i for i in formula_ids if i and i not in formulas],
                           'formulaParameters': params.get('formulaParamValues'),
                           'formulaDependencies': [
                               {'formulaId': i, **formulas[i]['compilation']}
                               for i in formula_ids if i in formulas],
                           'damageType': fields.get('damageType'),
                           'elementType': fields.get('damageElementalType'),
                           'weakBreakDamageRate': fields.get('weakBreakDamageRate'),
                           'recoverSP': fields.get('recoverSP'),
                           'recoverInterval': fields.get('recoverInterval'),
                           'runtimeReady': False})
        control_contracts[control_id] = {
            'skillId': control_id, 'source': source['source'], 'fps': record['fps'],
            'players': source['data']['skillPlayers'], 'rootOccurrences': roots,
            'objectKeys': sorted(reached), 'missingReferences': sorted(missing),
            'damageLeaves': leaves, 'runtimeReady': False,
            'pending': ['native-dispatch-conditions-and-hit-clock', 'runtime-attribute-and-formula-context'],
        }
    summaries = []
    for file in sorted((owners / 'owners').glob('*.json')):
        owner = read(file)
        entries = []
        for entry in owner['entries']:
            entries.append({key: entry.get(key) for key in (
                'skillId', 'slot', 'field', 'scope', 'source', 'name', 'levelRows',
                'controlSkillIds', 'missingControlIds')})
        contract = {'kind': 'cn-native-owner-source-contract', 'rulesetId': 'cn-pc-0.3.0.6',
                    'build': '2160028', 'ownerKey': owner['key'], 'name': owner['name'],
                    'source': owner['source'], 'entries': entries, 'issues': owner['issues'],
                    'runtimeReady': False}
        write(output / 'owners' / file.name, contract)
        ids = {i for entry in owner['entries'] for i in entry['controlSkillIds']}
        summaries.append({'ownerKey': owner['key'], 'entryCount': len(entries),
                          'controlCount': sum(i in control_contracts for i in ids),
                          'missingControlIds': sorted(ids - control_contracts.keys()),
                          'runtimeReady': False})
    write(output / 'controls.json', list(control_contracts.values()))
    write(output / 'formulas.json', formula_rows)
    write(output / 'formula-source.json', native_formula_report)
    game_rows = {r['title']: r for r in read(table_dir / 'game.json')['rows']}
    decay_percent = game_rows['Diminishing_Returns']
    decay_time = game_rows['Diminishing_Returns_Time']
    write(output / 'control-rules.json', {
        'build': '2160028', 'sourceTable': str(table_dir / 'game.json'),
        'percentBasisPoints': [int(v) for v in decay_percent['value'].split('|')],
        'windowSeconds': float(decay_time['value']),
        'sourceRows': [decay_percent, decay_time],
        'enemies': [{'id': r['id'], 'diminishingReturns': r.get('diminishingReturns')}
                    for r in read(table_dir / 'enemy.json')['rows']],
        'immunityRuntimeReady': False,
    })
    # Level overrides are kept separate from display strings and base parameters.
    override_tables = {}
    for file in sorted(table_dir.glob('skillsub*value*.json')):
        override_tables[file.stem] = read(file)['rows']
    write(output / 'overrides.json', override_tables)
    with gzip.open(output / 'objects.jsonl.gz', 'wt', encoding='utf-8') as stream:
        for key in sorted(objects):
            stream.write(json.dumps({'key': key, 'references': edges[key], **objects[key]}, ensure_ascii=False) + '\n')
    report = {'build': '2160028', 'owners': summaries, 'ownerCount': len(summaries),
              'heroCount': sum(s['ownerKey'].startswith('hero:') for s in summaries),
              'controlCount': len(control_contracts), 'objectCount': len(objects),
              'damageLeafOccurrences': sum(len(c['damageLeaves']) for c in control_contracts.values()),
              'formulaCount': len(formula_rows),
              'formulaSyntaxReadyCount': sum(r['compilation']['syntaxReady'] for r in formula_rows),
              'formulaNativeProgramCount': sum(r['nativeProgramReady'] for r in formula_rows),
              'runtimeReadyOwnerCount': 0, 'status': 'source-contracts-generated-execution-pending'}
    write(output / 'report.json', report)
    print(json.dumps({k: v for k, v in report.items() if k != 'owners'}, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, default=Path('work/cb3-cn-0306'))
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    compile_contracts(args.root, args.output)
