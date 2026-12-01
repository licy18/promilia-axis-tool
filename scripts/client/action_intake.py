"""客户端快照到动作候选的可恢复批处理入口。"""
from __future__ import annotations

import json
import time
from collections import Counter, defaultdict, deque
from pathlib import Path

from .action_compiler import compile_control, mechanism_tasks, owner_reachability
from .action_review import write_review
from .formats import FormatError, read_manifest, safe_child
from .intake import configure_unity, decode_record, ensure_output, file_stamp, select_mechanism_dependencies
from .semantic import read_json, rows_of, write_json
from .source_graph import SourceGraph


DEFAULT_MAPPING = {
    'owners': [{'kind': 'hero', 'table': 'hero'}, {'kind': 'kibo', 'table': 'pet'}],
    'skillTable': 'skill', 'levelTable': 'skill_level', 'logicTable': 'skillsub_logic',
    'summonTable': 'battlefield_item',
}


def table_rows(snapshot, name, required=True):
    base = snapshot / 'Assets/ResourcesAssets/Config/NewTable'
    matches = [p for p in base.glob('*.json') if p.stem.casefold() == name.casefold()]
    if len(matches) != 1:
        if not matches and not required:
            return [], None
        raise FormatError(f'table missing or ambiguous: {name}; supply --mapping for a changed layout')
    return rows_of(read_json(matches[0])), matches[0]


def language_lookup(snapshot):
    values = defaultdict(set)
    for path in sorted((snapshot / 'Assets/ResourcesLang').glob('*/Table/*.json')):
        if path.stem.lower() not in ('lang_hero', 'lang_pet', 'lang_skill', 'lang_skill_level'):
            continue
        for row in rows_of(read_json(path)):
            if 'id' in row and isinstance(row.get('value'), str):
                values[str(row['id'])].add(row['value'])
    return {key: next(iter(items)) for key, items in values.items() if len(items) == 1}


def entry_fields(row, configured=None):
    if configured is not None:
        for field, setting in configured.items():
            if field not in row:
                raise FormatError(f'configured owner field missing: {field}')
            yield field, setting['format'], setting.get('scope', 'unclassified')
        return
    for field, value in row.items():
        low = field.lower()
        if low == 'attackskill':
            yield field, 'id', 'input-candidate'
        elif low in ('passiveskilllist', 'backupskilllist', 'homeskilllist'):
            yield field, 'ids', 'backup-candidate' if low == 'backupskilllist' else 'passive-or-home-candidate'
        elif 'skilllist' in low and not any(part in low for part in ('count', 'path')):
            scope = 'input-candidate'
            if 'property' in low:
                scope = 'passive-candidate'
            elif low.startswith('kibo'):
                scope = 'duel-candidate'
            elif low == 'fixedskilllist':
                scope = 'fixed-unclassified'
            elif low not in ('skilllist', 'aerialskilllist', 'signatureskilllist', 'breakskilllist'):
                scope = 'unclassified'
            yield field, 'slots', scope


def parse_entries(value, format):
    if value in (None, '', 0):
        return [], []
    if format not in ('id', 'ids', 'slots'):
        raise FormatError(f'unknown skill reference format: {format}')
    entries, issues = [], []
    parts = [str(value)] if format == 'id' else str(value).split('|')
    for position, token in enumerate(parts):
        pieces = token.split('#')
        try:
            if format == 'slots':
                if len(pieces) not in (2, 3):
                    raise ValueError('expected slot#skill or slot#skill#level')
                slot, skill = map(int, pieces[:2])
                level = int(pieces[2]) if len(pieces) == 3 else None
            else:
                if len(pieces) != 1:
                    raise ValueError('expected skill id')
                slot, skill, level = None, int(token), None
            if skill <= 0:
                raise ValueError('non-positive skill id')
            entries.append({'skillId': skill, 'slot': slot, 'level': level, 'tokenIndex': position, 'raw': token})
        except ValueError as error:
            issues.append({'code': 'skill-reference-unparsed', 'tokenIndex': position, 'raw': token, 'error': str(error)})
    return entries, issues


def discover_owners(snapshot, mapping, selection=()):
    skills, skill_path = table_rows(snapshot, mapping['skillTable'])
    levels, level_path = table_rows(snapshot, mapping['levelTable'])
    logic, logic_path = table_rows(snapshot, mapping['logicTable'])
    names = language_lookup(snapshot)
    by_skill, by_logic, by_level = defaultdict(list), defaultdict(list), defaultdict(list)
    for i, row in enumerate(skills):
        by_skill[row.get('id')].append({'raw': row, 'source': {'file': str(skill_path), 'row': i}})
    for i, row in enumerate(logic):
        by_logic[row.get('skillId')].append({'raw': row, 'source': {'file': str(logic_path), 'row': i}})
    for i, row in enumerate(levels):
        by_level[row.get('skillId')].append({'raw': row, 'source': {'file': str(level_path), 'row': i}})
    owners, issues = [], []
    seen = set()
    for definition in mapping['owners']:
        rows, path = table_rows(snapshot, definition['table'])
        kind = definition['kind']
        if kind not in ('hero', 'kibo'):
            raise FormatError(f'unsupported owner kind: {kind}')
        for ri, row in enumerate(rows):
            oid = row.get(definition.get('idField', 'id'))
            if not isinstance(oid, int) or isinstance(oid, bool) or oid <= 0:
                issues.append({'code': 'owner-id-invalid', 'file': str(path), 'row': ri})
                continue
            key = f'{kind}:{oid}'
            if key in seen:
                raise FormatError(f'duplicate owner key: {key}')
            seen.add(key)
            if selection and key not in selection and str(oid) not in selection:
                continue
            name_ref = row.get(definition.get('nameField', 'name'))
            owner = {'key': key, 'kind': kind, 'id': oid, 'name': names.get(str(name_ref)), 'nameReference': name_ref,
                     'source': {'file': str(path), 'row': ri}, 'raw': row, 'entries': [], 'issues': [],
                     'publicAvailability': 'not-inferred-from-table-presence', 'runtimeReady': False}
            for field, fmt, scope in entry_fields(row, definition.get('entryFields')):
                entries, errors = parse_entries(row[field], fmt)
                owner['issues'].extend({**error, 'field': field} for error in errors)
                for entry in entries:
                    sid = entry['skillId']
                    # Different level mappings are preserved, not collapsed to the first subskill.
                    source_levels = [x for x in by_level.get(sid, []) if entry['level'] is None or
                                     x['raw'].get('level') == entry['level']]
                    controls = sorted({x['raw']['subSkillId'] for x in source_levels
                                       if isinstance(x['raw'].get('subSkillId'), int) and x['raw']['subSkillId'] > 0})
                    owner['entries'].append({**entry, 'field': field, 'scope': scope,
                        'source': {**owner['source'], 'field': field, 'tokenIndex': entry['tokenIndex']},
                        'name': names.get(str((by_skill.get(sid) or [{'raw': {}}])[0]['raw'].get('name'))),
                        'skillRows': by_skill.get(sid, []), 'levelRows': source_levels,
                        'logicRows': by_logic.get(sid, []), 'controlSkillIds': controls or [sid],
                        'controlMapping': 'skill-level-table' if controls else 'direct-id-candidate'})
            owners.append(owner)
    matched = {part for owner in owners for part in (owner['key'], str(owner['id']))}
    if set(selection) - matched:
        raise FormatError(f'owner selection not found: {sorted(set(selection) - matched)}')
    return owners, issues


def supplement_scripts(snapshot, output, profile):
    """从快照记录的本次 manifest 补充机制依赖；无法访问时保持部分成功。"""
    probe_path = snapshot / 'probe.json'
    if not probe_path.is_file():
        return {'exports': [], 'issues': [{'code': 'dependency-probe-missing'}]}
    probe = read_json(probe_path)
    result = {'exports': [], 'issues': [], 'deferred': []}
    all_records = probe.get('records', [])
    # Older intake snapshots did not retain the asset dependency pool. Reparse the exact recorded manifest.
    for package in probe.get('packages', []):
        if package.get('pipeline') == 'RawFileBuildPipeline':
            continue
        try:
            manifest = Path(package['manifest'])
            if file_stamp(manifest) != package.get('manifestStamp'):
                raise FormatError('dependency manifest changed since snapshot export')
            current = read_manifest(manifest)
            by_id = {r['index']: r for r in current['records']}
            for record in all_records:
                if record['manifest'] == str(manifest):
                    record['dependencyIds'] = by_id[record['index']]['dependencyIds']
        except (ValueError, OSError, KeyError) as error:
            result['issues'].append({'code': 'dependency-manifest-unavailable', 'package': package.get('name'), 'error': str(error)})
    existing = {p.stem.lower() for p in (snapshot / 'Unity').glob('*.json')}
    selected = [r for r in all_records if r['logicalPath'].lower() in existing]
    dependencies, result['deferred'] = select_mechanism_dependencies(all_records, selected)
    records = {f'{r["package"]}:{r["index"]}': r for r in [*dependencies, *[r for r in all_records
               if r['logicalPath'].lower().startswith('monoscripts')]] if r['logicalPath'].lower() not in existing}
    if not records:
        return result
    try:
        configure_unity(profile)
    except (ImportError, ValueError) as error:
        return {'exports': [], 'issues': [{'code': 'dependency-decoder-unavailable', 'error': str(error)}]}
    for record in records.values():
        try:
            package = next((p for p in probe['packages'] if p.get('manifest') == record['manifest']), None)
            if not package or file_stamp(Path(record['manifest'])) != package.get('manifestStamp'):
                raise FormatError('dependency manifest changed since snapshot export')
            target = safe_child(output, f'dependencies/{record["package"]}')
            receipt = safe_child(target, f'receipts/{record["index"]}.json')
            previous = read_json(receipt) if receipt.is_file() else None
            physical = safe_child(Path(record['packageDir']), record['file'])
            if file_stamp(physical) != record.get('sourceStamp'):
                raise FormatError('dependency payload changed since snapshot export')
            expected = {'source': record, 'profile': profile}
            if previous and previous.get('inputs') == expected and previous['result'].get('status') == 'exported' and \
                    all(safe_child(target, p).is_file() for p in previous['result'].get('outputs', [])):
                exported = {**previous['result'], 'reused': True}
            else:
                exported = decode_record(record, target, None, 10)
                write_json(receipt, {'inputs': expected, 'result': exported})
            result['exports'].append({'logicalPath': record['logicalPath'], **exported})
            if exported['status'] != 'exported':
                result['issues'].append({'code': 'dependency-export-partial', 'logicalPath': record['logicalPath']})
        except (ValueError, OSError) as error:
            result['issues'].append({'code': 'dependency-source-unavailable', 'logicalPath': record['logicalPath'], 'error': str(error)})
    return result


def code_targets(code_index, tasks):
    if not code_index:
        return
    types = read_json(code_index).get('types', [])
    for task in tasks:
        name = (task.get('type') or {}).get('class', '')
        stem = name.removesuffix('Data')
        task['codeTargets'] = [{'name': t['name'], 'line': t.get('line'), 'methods': t.get('methods', []),
                                'note': 'name-based-navigation-candidate'} for t in types
                               if name and (t['name'] in (name, stem) or t['name'].startswith(stem + '`'))]


def run_actions(snapshot: Path, output: Path, *, resume=False, mapping=None, owners=(),
                dependency_roots=(), resolve_dependencies=False, unity_profile=None, code_index=None):
    started = time.monotonic()
    snapshot, output = snapshot.resolve(), output.resolve()
    ensure_output(snapshot, output, resume)
    checkpoint = output / 'action-progress.json'
    old = read_json(checkpoint) if resume and checkpoint.is_file() else None
    if resume and old is None and any(output.iterdir()):
        raise FormatError('resume requires action-progress.json')
    if old and old.get('snapshot') != str(snapshot):
        raise FormatError('action snapshot path changed; use a new output directory')
    # An incomplete operation never leaves a prior complete report looking current.
    write_json(output / 'report.json', {'kind': 'azpr-action-intake-report', 'status': 'running', 'runtimeReady': False})
    compiler_stamp = {str(p.name): file_stamp(p) for p in [Path(__file__), Path(__file__).with_name('action_compiler.py'),
                                                         Path(__file__).with_name('source_graph.py')]}
    progress = {'snapshot': str(snapshot), 'compilerStamp': compiler_stamp, 'controls': {}}
    write_json(checkpoint, progress)
    dependency_report = supplement_scripts(snapshot, output, unity_profile) if resolve_dependencies else {'exports': [], 'issues': []}
    write_json(output / 'dependencies.json', dependency_report)
    roots = [snapshot / 'Unity']
    for extra in dependency_roots:
        root = extra.resolve()
        if not root.is_dir() or root == output or root.is_relative_to(output):
            raise FormatError(f'invalid external dependency directory: {root}')
        roots.append(root / 'Unity' if (root / 'Unity').is_dir() else root)
    paths = [p for root in roots for p in root.glob('*.json')]
    paths += list((output / 'dependencies').glob('*/Unity/*.json'))
    if not paths:
        raise FormatError('no exported Unity objects; run ingest --unity first')
    graph = SourceGraph(output / 'source-index.sqlite')
    try:
        index_report = graph.index(paths)
        write_json(output / 'source-index-report.json', {**index_report, **graph.audit()})
        roster, issues = discover_owners(snapshot, mapping or DEFAULT_MAPPING, tuple(owners))
        summon_rows, summon_path = table_rows(snapshot, (mapping or DEFAULT_MAPPING).get('summonTable', 'battlefield_item'), required=False)
        summon_skills = defaultdict(list)
        for index, row in enumerate(summon_rows):
            entries, errors = parse_entries(row.get('skillList'), 'slots')
            for entry in entries:
                summon_skills[row.get('id')].append({**entry, 'source': {'file': str(summon_path), 'row': index, 'field': 'skillList'}})
        progress['summonTableStamp'] = file_stamp(summon_path) if summon_path else None
        pending = deque(sorted({sid for owner in roster for entry in owner['entries'] for sid in entry['controlSkillIds']}))
        controls, reused, compiled = {}, 0, 0
        changes = set(index_report['changed'] + index_report['removed'])
        old_controls = (old or {}).get('controls', {}) if (old or {}).get('compilerStamp') == compiler_stamp else {}
        if (old or {}).get('summonTableStamp') != progress['summonTableStamp']:
            old_controls = {}
        while pending:
            sid = pending.popleft()
            if sid in controls:
                continue
            prior = old_controls.get(str(sid))
            target = output / 'controls' / f'{sid}.json'
            new_keys = graph.controls.get(sid, [])
            can_reuse = prior and target.is_file() and not graph.conflicts and \
                prior.get('outputStamp') == file_stamp(target) and not changes.intersection(prior['dependencyFiles']) and \
                prior.get('controlObjects') == new_keys and not any(x in graph.meta for x in prior.get('missingObjects', []))
            if can_reuse and any((graph.bullets if x['kind'] == 'bullet' else graph.elements).get(x['id'])
                                 for x in prior.get('missingSymbols', [])):
                can_reuse = False
            if can_reuse:
                control = read_json(target)
                reused += 1
            else:
                try:
                    control = compile_control(graph, sid, summon_skills=summon_skills)
                except (ValueError, TypeError, KeyError, IndexError) as error:
                    control = {'controlSkillId': sid, 'forms': [], 'runtimeReady': False, 'status': 'partial',
                        'dependencyFiles': sorted({p for key in new_keys for p in graph.meta[key]['sources']}),
                        'missingObjects': [], 'issues': [{'code': 'control-layout-unrecognized', 'error': str(error)}]}
                write_json(target, control)
                compiled += 1
            controls[sid] = control
            progress['controls'][str(sid)] = {'dependencyFiles': control['dependencyFiles'],
                                            'missingObjects': control['missingObjects'], 'controlObjects': new_keys,
                                            'missingSymbols': control.get('missingSymbols', []), 'outputStamp': file_stamp(target)}
            for form in control['forms']:
                pending.extend(edge['targetControlSkillId'] for edge in form['transitions'])
                pending.extend(entry['skillId'] for summon in form.get('summons', []) for entry in summon['skillDeclarations'])
            if len(controls) % 100 == 0:
                write_json(checkpoint, progress)
                print(f'action compile {len(controls)} controls', flush=True)
        for owner in roster:
            owner_reachability(owner, controls)
            write_json(output / 'owners' / f'{owner["kind"]}-{owner["id"]}.json', owner)
        # Account for every source control without guessing ownership from an ID prefix.
        unassigned = []
        for sid, keys in sorted(graph.controls.items()):
            if sid in controls:
                continue
            for key in keys:
                raw = graph.get(key)
                if raw is None:
                    continue
                source_control = raw.get('skillControlData', {})
                players = source_control.get('skillPlayers', [])
                unassigned.append({'controlSkillId': sid, 'source': graph.locator(key),
                    'scope': 'source-inventory-owner-and-entry-unresolved', 'runtimeReady': False,
                    'forms': [{'id': f'{sid}:{i}', 'subSkillIndex': i, 'frameRate': source_control.get('framePerSecond'),
                        'playerSkillId': p.get('skillId'), 'timelineLengths': p.get('frameCountDict', [])}
                        for i, p in enumerate(players)] if isinstance(players, list) else []})
        write_json(output / 'unassigned-control-inventory.json', {'kind': 'azpr-unassigned-source-controls', 'controls': unassigned})
        tasks = mechanism_tasks(controls, roster)
        code_targets(code_index, tasks)
        write_json(output / 'mechanism-tasks.json', {'kind': 'azpr-action-mechanism-tasks', 'tasks': tasks})
        all_forms = [form for c in controls.values() for form in c['forms']]
        catalog = {'kind': 'azpr-client-action-candidates', 'schemaVersion': 1, 'runtimeReady': False,
                   'snapshot': str(snapshot), 'owners': [{'key': o['key'], 'name': o['name'],
                       'path': f'owners/{o["kind"]}-{o["id"]}.json', 'entryCount': len(o['entries']),
                       'reachableFormCount': len(o['graph']['conditionalReachableForms'])} for o in roster],
                   'controls': [{'controlSkillId': sid, 'path': f'controls/{sid}.json', 'formCount': len(c['forms'])}
                                for sid, c in sorted(controls.items())],
                   'unassignedInventory': 'unassigned-control-inventory.json'}
        write_json(output / 'action-catalog.json', catalog)
        issue_counts = Counter(i['code'] for o in roster for i in o['issues'])
        issue_counts.update(i['code'] for c in controls.values() for i in c['issues'])
        issue_counts.update(i['code'] for f in all_forms for i in f['issues'])
        issue_counts.update(i['code'] for i in issues + dependency_report['issues'])
        write_json(checkpoint, progress)
        report = {'kind': 'azpr-action-intake-report', 'status': 'partial' if issue_counts or index_report['conflicts'] or
                  index_report['sourceFailures'] else 'complete', 'runtimeReady': False,
                  'completionMeaning': 'candidate-discovery-not-runtime-integration',
                  'owners': dict(Counter(o['kind'] for o in roster)),
                  'entryRecords': sum(len(o['entries']) for o in roster), 'controls': len(controls),
                  'forms': len(all_forms), 'events': sum(len(f['events']) for f in all_forms),
                  'transitions': sum(len(f['transitions']) for f in all_forms),
                  'draftTimelineForms': sum(f['capabilities']['draftTimeline'] for f in all_forms),
                  'runtimeReadyForms': 0, 'mechanismTypes': len(tasks), 'issuesByCode': dict(issue_counts),
                  'unassignedSourceControls': len(unassigned),
                  'compiledControls': compiled, 'reusedControls': reused,
                  'parsedSourceFiles': index_report['parsed'], 'reusedSourceFiles': index_report['reused'],
                  'seconds': round(time.monotonic() - started, 3)}
        write_json(output / 'report.json', report)
        write_summary(output, report, tasks, roster)
        write_review(output, roster, controls, report)
        return report
    finally:
        graph.close()


def write_summary(output, report, tasks, roster):
    lines = ['# 客户端动作自动发现', '', '当前结果是动作候选与源时间线，尚未接入伤害模拟。', '',
             f'- 英雄记录 {report["owners"].get("hero", 0)}，奇波记录 {report["owners"].get("kibo", 0)}。',
             f'- {report["controls"]} 个控制入口、{report["forms"]} 个形态候选、{report["events"]} 个事件。',
             f'- {report["mechanismTypes"]} 类共用组件；首次/增量耗时 {report["seconds"]} 秒。', '',
             '## 角色与奇波', '', '| 来源记录 | 名称 | 入口声明 | 条件可达形态候选 |', '| --- | --- | ---: | ---: |']
    for owner in roster:
        name = str(owner.get('name') or owner['nameReference']).replace('|', '\\|').replace('\n', ' ')
        lines.append(f'| [{owner["key"]}](owners/{owner["kind"]}-{owner["id"]}.json) | {name} | {len(owner["entries"])} | {len(owner["graph"]["conditionalReachableForms"])} |')
    lines += ['', '## 按共用机制处理', '', '| 组件 | 受影响记录 | 形态数 | 对象数 |', '| --- | ---: | ---: | ---: |']
    for task in tasks:
        lines.append(f'| {task["key"]} | {len(task["owners"])} | {len(task["forms"])} | {task["objectCount"]} |')
    lines += ['', '## 未解决项', '', '```json', json.dumps(report['issuesByCode'], ensure_ascii=False, indent=2), '```', '',
              '源对象/引用保存在 source-index.sqlite；controls/ 保留每个子技能事件和输入窗口，owners/ 保留表行与入口映射。',
              'frameCountDict 是源时间线长度；effectiveOccupancyFrames 和伤害保持未知。跳转边保留原始条件，未将多形态或蓄力循环自动认定为可直接施放。',
              '同帧源顺序用于复盘，尚未证明客户端执行优先级。未使用旧人数、角色配方、历史地址或哈希准入。']
    (output / 'ACTIONS.md').write_text('\n'.join(lines), encoding='utf-8', errors='backslashreplace')
