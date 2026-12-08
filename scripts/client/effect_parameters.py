"""编译技能等级覆盖；按来源三元组定位，不把零值视作缺失。"""
import re
from collections import Counter, defaultdict


def compile_parameter_overrides(rows, source_file):
    entries = defaultdict(list)
    for position, row in enumerate(rows):
        issues, values = [], {}
        identity = [row.get(name) for name in ('elementId', 'skillId', 'level')]
        if not all(type(value) is int and value > 0 for value in identity):
            issues.append({'code': 'parameter-override-identity-invalid'})
        text = row.get('valueParam')
        if not isinstance(text, str):
            issues.append({'code': 'parameter-override-layout-invalid'})
        else:
            for token in text.split('|'):
                match = re.fullmatch(r'([1-9][0-9]*)#(-?[0-9]+)', token)
                if not match:
                    issues.append({'code': 'parameter-override-token-invalid', 'token': token})
                    continue
                key, value = map(int, match.groups())
                if key > 2147483647 or not -2147483648 <= value <= 2147483647:
                    issues.append({'code': 'parameter-override-int32-overflow', 'token': token})
                    continue
                if key in values:
                    issues.append({'code': 'parameter-override-slot-duplicate', 'slot': key})
                values[key] = value
        entries[':'.join(map(str, identity))].append({'identity': identity, 'values': values,
            'raw': row, 'source': {'file': str(source_file), 'pointer': f'/rows/{position}'}, 'issues': issues})
    for alternatives in entries.values():
        if len(alternatives) > 1:
            for entry in alternatives:
                entry['issues'].append({'code': 'parameter-override-key-ambiguous'})
    return {'kind': 'azpr-client-parameter-overrides', 'schemaVersion': 1,
            'indexBase': 1, 'entries': dict(entries),
            'issues': dict(Counter(i['code'] for variants in entries.values() for row in variants for i in row['issues']))}


def resolve_effect_parameters(node, overrides, skill_id, level, parameter_count=None):
    template = node.get('selectedParameterTemplate')
    if not template or node.get('conflictingDeclarations'):
        return {'ready': False, 'reason': 'parameter-template-unresolved'}
    if not all(type(v) is int and v > 0 for v in (node.get('elementId'), skill_id, level)):
        return {'ready': False, 'reason': 'parameter-context-invalid'}
    if (not isinstance(overrides, dict) or overrides.get('kind') != 'azpr-client-parameter-overrides' or
            overrides.get('schemaVersion') != 1 or overrides.get('indexBase') != 1):
        return {'ready': False, 'reason': 'parameter-index-base-unresolved'}
    if not isinstance(overrides.get('entries'), dict):
        return {'ready': False, 'reason': 'parameter-override-index-unresolved'}
    key = f"{node['elementId']}:{skill_id}:{level}"
    choices = overrides.get('entries', {}).get(key, [])
    if len(choices) > 1 or (choices and choices[0]['issues']):
        return {'ready': False, 'reason': 'parameter-override-unresolved', 'candidates': choices}
    values = template['values']
    replacements = {int(k): v for k, v in choices[0]['values'].items()} if choices else {}
    count = parameter_count if parameter_count is not None else max(len(values), max(replacements, default=0))
    if type(count) is not int or count < 0 or count > 4096:
        return {'ready': False, 'reason': 'parameter-request-size-invalid'}
    result, provenance = [], []
    for index in range(count):
        if index + 1 in replacements:
            result.append(replacements[index + 1])
            provenance.append({'kind': 'skill-level-override', 'slot': index + 1, 'source': choices[0]['source']})
        elif index < len(values):
            result.append(values[index])
            provenance.append({'kind': 'base-template', 'field': f"{template['field']}/{index}"})
        else:
            result.append(0)
            provenance.append({'kind': 'client-out-of-range-zero', 'index': index})
    return {'ready': True, 'identity': key, 'values': result, 'provenance': provenance,
            'runtimeReady': False, 'scope': 'resolved-parameters-not-final-effect-execution'}
