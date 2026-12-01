"""原始表目录、逐字段差异与迁移任务。所有分类仅用于检索，不证明战斗语义。"""
from __future__ import annotations

import json
import os
import re
import uuid
from pathlib import Path

from .formats import FormatError, safe_child


FOCUS = {
    'skills': r'skill|battle|buff|effect|element|技能|效果',
    'damage': r'formula|damage|property|attribute|fight|defense|物理|魔法|伤害|防御',
    'equipment': r'accessory|equip|weapon|suit|affix|装备|套装|词条',
    'hero-growth': r'hero|rank|talent|awak|star|培养|天赋|突破',
    'kibo-growth': r'kibo|pet|gene|dna|bond|奇波|基因|羁绊',
}


def read_json(path: Path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write_json(path: Path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n'
    # Unity 字符串可能含 surrogateescape；用 JSON Unicode escape 保留，不替换或丢失字节。
    # 不把很长的资源名再拼进临时文件名，避免 Windows MAX_PATH 边界。
    temporary = path.with_name('.' + uuid.uuid4().hex + '.tmp')
    try:
        temporary.write_bytes(serialized.encode('utf-8', errors='backslashreplace'))
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def rows_of(value) -> list:
    if isinstance(value, list):
        return value
    if isinstance(value, dict):
        for key in ('rows', 'items', 'entries'):
            if isinstance(value.get(key), list):
                return value[key]
        # 未识别形状保留整个对象，不把字典中的 ID 值猜成旧表结构。
        return [value]
    return [value]


def json_type(value):
    if value is None:
        return 'null'
    if isinstance(value, bool):
        return 'boolean'
    if isinstance(value, int):
        return 'integer'
    if isinstance(value, float):
        return 'number'
    if isinstance(value, str):
        return 'string'
    if isinstance(value, list):
        return 'array'
    return 'object'


def row_map(rows: list):
    for key in ('id', 'ID', 'Id', 'key'):
        ids = [json.dumps(row.get(key), ensure_ascii=False, sort_keys=True)
               if isinstance(row, dict) and key in row and row[key] is not None else None for row in rows]
        if rows and all(value is not None for value in ids) and len(set(ids)) == len(ids):
            return key, dict(zip(ids, rows))
    return None, {str(i): row for i, row in enumerate(rows)}


def comparable_rows(rows, fields):
    numeric = {field['name'] for field in fields if field.get('declaredType') in ('int64', 'long')}
    result = []
    for row in rows:
        if not isinstance(row, dict):
            result.append(row)
            continue
        copy = dict(row)
        for name in numeric & row.keys():
            value = row[name]
            if (isinstance(value, int) and not isinstance(value, bool)) or \
                    (isinstance(value, str) and re.fullmatch(r'-?\d+', value)):
                copy[name] = str(int(value))
        result.append(copy)
    return result


def comparable_field(field):
    if field.get('declaredType') in ('int64', 'long') and set(field['observedTypes']) <= {'string', 'integer'}:
        return {**field, 'observedTypes': ['int64-decimal']}
    return field


def inspect_table(path: Path, root: Path) -> dict:
    value = read_json(path)
    rows = rows_of(value)
    declared = value.get('fields', []) if isinstance(value, dict) else []
    if not isinstance(declared, list):
        declared = []
    schema = {}
    for row in rows:
        if not isinstance(row, dict):
            schema.setdefault('$value', set()).add(json_type(row))
            continue
        for key, item in row.items():
            schema.setdefault(key, set()).add(json_type(item))
    for field in declared:
        if isinstance(field, dict) and isinstance(field.get('name'), str):
            schema.setdefault(field['name'], set())
    declared_map = {field['name']: field for field in declared if isinstance(field, dict) and 'name' in field}
    fields = [{'name': name, 'observedTypes': sorted(types),
               'declaredType': declared_map.get(name, {}).get('type'),
               'comment': declared_map.get(name, {}).get('comment')}
              for name, types in sorted(schema.items())]
    relative = path.relative_to(root).as_posix()
    search = relative + ' ' + ' '.join(str(field) for field in fields)
    identity, _ = row_map(rows)
    return {'id': relative, 'path': relative, 'rowCount': len(rows), 'rowKey': identity,
            'rowComparison': 'identity' if identity else 'position', 'fields': fields,
            'focus': [name for name, pattern in FOCUS.items() if re.search(pattern, search, re.I)]}


def build_catalog(assets: Path, client_id: str) -> dict:
    tables, issues = [], []
    for path in sorted(assets.rglob('*.json')):
        try:
            tables.append(inspect_table(path, assets))
        except (ValueError, OSError) as error:
            issues.append({'path': path.relative_to(assets).as_posix(), 'error': str(error)})
    return {'schemaVersion': 1, 'kind': 'azpr-client-catalog', 'clientId': client_id,
            'assetsRoot': str(assets.resolve()), 'tableCount': len(tables),
            'rowCount': sum(table['rowCount'] for table in tables), 'tables': tables,
            'issues': issues, 'classification': 'retrieval-hints-only', 'runtimeReady': False}


def load_catalog(root: Path) -> tuple[dict, Path]:
    catalog_file = root / 'catalog.json'
    if catalog_file.is_file():
        catalog = read_json(catalog_file)
        assets = root / 'Assets'
        if not assets.is_dir():
            raise FormatError(f'missing snapshot Assets: {assets}')
        return catalog, assets
    assets = root / 'Assets' if (root / 'Assets').is_dir() else root
    return build_catalog(assets, root.name), assets


def compare_snapshots(before: Path, after: Path, output: Path) -> dict:
    old, old_root = load_catalog(before)
    new, new_root = load_catalog(after)
    # Windows 资源路径大小写不是表语义；列名与行数据仍严格区分大小写。
    old_tables = {table['id'].casefold(): table for table in old['tables']}
    new_tables = {table['id'].casefold(): table for table in new['tables']}
    changes = []
    table_issues = []
    for table_id in sorted(old_tables.keys() | new_tables.keys()):
        previous, current = old_tables.get(table_id), new_tables.get(table_id)
        if previous is None or current is None:
            changes.append({'table': table_id, 'status': 'added' if previous is None else 'removed',
                            'rowCount': (current or previous)['rowCount'], 'focus': (current or previous)['focus']})
            continue
        try:
            old_rows = rows_of(read_json(safe_child(old_root, previous['path'])))
            new_rows = rows_of(read_json(safe_child(new_root, current['path'])))
        except (ValueError, OSError) as error:
            table_issues.append({'table': table_id, 'error': str(error)})
            continue
        old_rows = comparable_rows(old_rows, previous['fields'])
        new_rows = comparable_rows(new_rows, current['fields'])
        old_key, old_map = row_map(old_rows)
        new_key, new_map = row_map(new_rows)
        key = old_key if old_key == new_key else None
        if key is None:
            old_map = {str(i): row for i, row in enumerate(old_rows)}
            new_map = {str(i): row for i, row in enumerate(new_rows)}
        additions = [identity for identity in new_map if identity not in old_map]
        removals = [identity for identity in old_map if identity not in new_map]
        changed = []
        for identity in old_map.keys() & new_map.keys():
            left, right = old_map[identity], new_map[identity]
            # JSON 比较保留 boolean/number 差异；Python 的 True == 1 不适合数据差异。
            if json.dumps(left, sort_keys=True, ensure_ascii=False) == json.dumps(right, sort_keys=True, ensure_ascii=False):
                continue
            fields = sorted(k for k in left.keys() | right.keys()
                            if k not in left or k not in right or
                            json.dumps(left[k], sort_keys=True) != json.dumps(right[k], sort_keys=True)) \
                if isinstance(left, dict) and isinstance(right, dict) else ['$value']
            changed.append({'key': identity, 'fields': fields})
        old_fields = {field['name']: field for field in previous['fields']}
        new_fields = {field['name']: field for field in current['fields']}
        schema = {'added': sorted(new_fields.keys() - old_fields.keys()),
                  'removed': sorted(old_fields.keys() - new_fields.keys()),
                  'changed': sorted(name for name in old_fields.keys() & new_fields.keys()
                                    if comparable_field(old_fields[name]) != comparable_field(new_fields[name]))}
        if additions or removals or changed or any(schema.values()):
            detail = {'table': table_id, 'beforePath': previous['path'], 'afterPath': current['path'],
                      'rowKey': key, 'rowComparison': 'identity' if key else 'position',
                      'addedRows': additions, 'removedRows': removals,
                      'changedRows': sorted(changed, key=lambda row: row['key']), 'schema': schema}
            detail_path = safe_child(output / 'tables', table_id)
            write_json(detail_path, detail)
            changes.append({'table': table_id, 'status': 'changed', 'schema': schema,
                            'addedRows': len(additions), 'removedRows': len(removals),
                            'changedRows': len(changed), 'focus': current['focus'],
                            'details': detail_path.relative_to(output).as_posix(),
                            'rowComparison': detail['rowComparison']})
    resource_changes = []
    resource_issues = []
    def resources(root):
        return {file.relative_to(root).as_posix(): file for folder in ('Unity', 'Lua', 'Proto')
                for file in (root / folder).rglob('*') if file.is_file()}
    compare_resources = (before / 'catalog.json').is_file() and (after / 'catalog.json').is_file()
    old_resources, new_resources = (resources(before), resources(after)) if compare_resources else ({}, {})
    for name in sorted(old_resources.keys() | new_resources.keys()):
        left, right = old_resources.get(name), new_resources.get(name)
        if left is None or right is None:
            resource_changes.append({'path': name, 'status': 'added' if left is None else 'removed'})
            continue
        try:
            if name.endswith('.json'):
                left_value, right_value = read_json(left), read_json(right)
                equal = json.dumps(left_value, sort_keys=True) == json.dumps(right_value, sort_keys=True)
            else:
                equal = left.read_bytes() == right.read_bytes()
            if not equal:
                entry = {'path': name, 'status': 'changed',
                         'comparison': 'json-structure' if name.endswith('.json') else 'bytes',
                         'focus': [key for key, pattern in FOCUS.items() if re.search(pattern, name, re.I)]}
                if name.endswith('.json'):
                    count, samples = changed_json_paths(left_value, right_value)
                    entry.update(changedFieldCount=count, changedFieldSamples=samples,
                                 samplesTruncated=count > len(samples))
                resource_changes.append(entry)
        except (ValueError, OSError) as error:
            resource_issues.append({'path': name, 'error': str(error)})
    coverage = {label: read_json(root / 'report.json') for label, root in (('before', before), ('after', after))
                if (root / 'report.json').is_file()}
    coverage = {label: {key: value.get(key) for key in ('status', 'selected', 'unityRequested', 'lua')}
                for label, value in coverage.items()}
    incomplete = any(value['status'] == 'partial' for value in coverage.values())
    report = {'schemaVersion': 1, 'kind': 'azpr-client-semantic-diff',
              'beforeClient': old['clientId'], 'afterClient': new['clientId'],
              'changes': changes, 'changedTableCount': len(changes),
              'resourceChanges': resource_changes, 'changedResourceCount': len(resource_changes) if compare_resources else None,
              'resourceComparison': 'compared' if compare_resources else 'skipped-assets-only-baseline',
              'resourceIssues': resource_issues,
              'tableIssues': table_issues, 'inputCoverage': coverage,
              'interpretation': 'exported-artifact-differences; missing outputs are not proof of removed client resources',
              'normalizations': ['resource-path-case', 'declared-int64-decimal-representation'],
              'inputIssues': {'before': old.get('issues', []), 'after': new.get('issues', [])},
              'status': 'partial' if old.get('issues') or new.get('issues') or resource_issues or table_issues or incomplete else 'complete',
              'runtimeReady': False}
    write_json(output / 'diff.json', report)
    return report


def changed_json_paths(before, after, limit=128):
    count, samples = 0, []
    def visit(left, right, path):
        nonlocal count
        if isinstance(left, dict) and isinstance(right, dict):
            for key in sorted(left.keys() | right.keys()):
                if key in left and key in right:
                    visit(left[key], right[key], path + '/' + key)
                else:
                    record(path + '/' + key)
        elif isinstance(left, list) and isinstance(right, list):
            for index in range(max(len(left), len(right))):
                if index < len(left) and index < len(right):
                    visit(left[index], right[index], path + '/' + str(index))
                else:
                    record(path + '/' + str(index))
        elif json_type(left) != json_type(right) or left != right:
            record(path)
    def record(path):
        nonlocal count
        count += 1
        if len(samples) < limit:
            samples.append(path or '/')
    visit(before, after, '')
    return count, samples


def project_snapshot(snapshot: Path, output: Path, mapping_path: Path | None = None) -> dict:
    catalog, assets = load_catalog(snapshot)
    mapping = read_json(mapping_path) if mapping_path else {'collections': {}}
    if not isinstance(mapping.get('collections'), dict):
        raise FormatError('mapping.collections must be an object')
    tables = {table['id']: table for table in catalog['tables']}
    collections = {}
    for name, rule in mapping['collections'].items():
        table_id = rule['table']
        if table_id not in tables:
            raise FormatError(f'mapping table missing: {table_id}')
        source_rows = rows_of(read_json(safe_child(assets, table_id)))
        fields = rule.get('fields', {})
        items = []
        for row_index, row in enumerate(source_rows):
            if not isinstance(row, dict) or any(source not in row for source in fields.values()):
                raise FormatError(f'mapping missing field at {table_id}:{row_index}')
            items.append({'values': {target: row[source] for target, source in fields.items()},
                          'raw': row, 'source': {'table': table_id, 'row': row_index}})
        collections[name] = {'items': items, 'count': len(items)}
    candidate = {'schemaVersion': 1, 'kind': 'azpr-client-candidate-database',
                 'clientId': catalog['clientId'], 'runtimeReady': False,
                 'collections': collections, 'rawTables': list(tables),
                 'note': '仅完成原始数据投影；动作、公式、装备槽位与培养语义须由对应适配器实现。'}
    write_json(output / 'candidate-database.json', candidate)
    plan = {'schemaVersion': 1, 'kind': 'azpr-client-mechanics-plan', 'clientId': catalog['clientId'],
            'runtimeReady': False, 'subsystems': []}
    requirements = {
        'skills': ['动作入口与形态', 'control/element 引用', '命中时点、资源与冷却', '同帧事件顺序'],
        'damage': ['伤害类型与属性 enum', '公式调用链与定点数舍入', '物理/魔法乘区是否取消', '防御、抗性、韧性结算'],
        'equipment': ['装备实体与槽位结构', '词条与套装触发', '强化与随机属性', '角色兼容性'],
        'hero-growth': ['新增培养表与引用', '属性合并/覆盖顺序', '技能等级与天赋', '培养维度合法范围'],
        'kibo-growth': ['新增培养表与引用', '奇波属性与继承', '主动/被动触发', '培养维度合法范围'],
    }
    for name in FOCUS:
        selected = [table for table in catalog['tables'] if name in table['focus']]
        plan['subsystems'].append({'id': name, 'status': 'unresolved',
                                   'candidateTables': [table['id'] for table in selected],
                                   'requiredChecks': requirements[name], 'evidence': [],
                                   'implementation': None})
    write_json(output / 'mechanics-plan.json', plan)
    lines = ['# 客户端机制接入清单', '', f"客户端：`{catalog['clientId']}`", '',
             '分类来自表名和字段，仅是检索线索。原始内容已保留；此清单不授予模拟正确性。', '']
    for subsystem in plan['subsystems']:
        lines += [f"## {subsystem['id']}", '',
                  *[f'- [ ] {check}' for check in subsystem['requiredChecks']], '',
                  *[f'- `{table}`' for table in subsystem['candidateTables']], '']
    (output / 'MECHANICS.md').write_text('\n'.join(lines), encoding='utf-8')
    return candidate
