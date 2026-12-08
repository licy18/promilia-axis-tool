"""批量连接伤害、Buff、资源与公式来源；中间表示不冒充最终结算器。"""
from __future__ import annotations

import json
import sqlite3
import time
import zlib
from collections import Counter, defaultdict
from pathlib import Path

from .formats import FormatError
from .intake import ensure_output
from .semantic import read_json, rows_of, write_json
from .effect_parameters import compile_parameter_overrides, resolve_effect_parameters


KINDS = {
    'TDamageElementParams': 'damage', 'TBuffElementParams': 'buff',
    'TSpElementParams': 'resource', 'TChangePropertyElementParams': 'property',
    'TConsumePackElementParams': 'conditional-consume',
    'TTriggerElementParams': 'trigger', 'TLayerControlElementParams': 'layers',
    'TStackElementParams': 'stack', 'TShieldElementParams': 'shield',
    'TSummonElementParams': 'summon', 'TSwitchSkillIndexElementParams': 'form-switch',
}
LIFECYCLE = ('time', 'frequency', 'frequencyType', 'isLasting', 'combineType',
             'combineNumber', 'maxCount', 'mutuallyExclusiveId', 'clearType',
             'exitBattleClear', 'snapshot', 'inherit', 'inheritType')
TARGETING = ('executeTargetType', 'affectedEntityTypeData', 'areaType', 'types',
             'defaultConditions', 'checkTarget', 'executeTarget')


def compile_effect_node(key, class_name, raw, sources, links, formulas, parameter_policy=None):
    """保留原始值和路径。没有把持续时间、层数枚举或数值乘区强行归一化。"""
    issues = []
    params = raw.get('formulaParams', {})
    if not isinstance(params, dict):
        issues.append({'code': 'formula-parameter-layout-unrecognized'})
        params = {}
    references = []
    declarations = [(f'/formulaParams/{name}', params[name])
                    for name in ('function_1', 'function_2') if name in params]
    if 'function_3' in raw:
        declarations.append(('/function_3', raw['function_3']))
    for field, identifier in declarations:
        matches = formulas.get(identifier, []) if type(identifier) is int else []
        status = ('declared-zero' if type(identifier) is int and identifier == 0 else
                  'linked' if len(matches) == 1 else 'missing' if not matches else 'ambiguous')
        references.append({'field': field, 'id': identifier, 'status': status,
                           'definitions': matches})
        if status in ('missing', 'ambiguous'):
            issues.append({'code': f'formula-{status}', 'field': field, 'id': identifier})
    nested_values = params.get('formulaParamValues')
    flat_values = raw.get('functionParams')
    selected_template = None
    if (class_name in KINDS and parameter_policy and parameter_policy.get('baseParameterSource') == 'functionParams'
            and isinstance(flat_values, list) and all(type(v) is int for v in flat_values)):
        selected_template = {'field': '/functionParams', 'values': flat_values,
            'profile': parameter_policy['id'], 'evidence': parameter_policy['evidence'],
            'scope': 'base-template-not-final-values', 'requiresSkillLevelOverrides': True}
    if nested_values is not None and flat_values is not None and nested_values != flat_values:
        issues.append({'code': 'formula-parameter-layout-disagreement'})
    for link in links:
        if link['error']:
            issues.append({'code': link['error'], 'field': link['field'], 'target': link['target']})
    return {
        'object': key, 'class': class_name, 'kind': KINDS.get(class_name, 'unimplemented-element'),
        'elementId': raw.get('elementConfigId'), 'sources': sources,
        'formulaReferences': references,
        'parameterDeclarations': {'nested': nested_values, 'flat': flat_values},
        'selectedParameterTemplate': selected_template,
        'lifecycleDeclaration': {name: raw[name] for name in LIFECYCLE if name in raw},
        'targetDeclaration': {name: raw[name] for name in TARGETING if name in raw},
        'referenceEdges': links, 'raw': raw, 'issues': issues,
        'status': 'linked-declaration' if not issues else 'unresolved-declaration',
        'runtimeReady': False,
        'pendingRuntimeSemantics': ['activation-and-target-context', 'formula-evaluation-and-rounding',
                                    'lifecycle-order-and-units', 'core-effect-adapter'],
    }


def run_effects(candidates: Path, output: Path, profile_path=None, supplement_path=None):
    started = time.perf_counter()
    candidates, output = candidates.resolve(), output.resolve()
    catalog = read_json(candidates / 'action-catalog.json')
    snapshot = Path(catalog['snapshot']).resolve()
    control_paths = sorted((candidates / 'controls').glob('*.json'))
    if supplement_path:
        supplement_path = Path(supplement_path).resolve()
        if output == supplement_path or output.is_relative_to(supplement_path) or supplement_path.is_relative_to(output):
            raise FormatError('supplement overlaps effect output')
        supplement = read_json(supplement_path / 'report.json')
        if (supplement.get('kind') != 'azpr-client-control-supplement'
                or supplement.get('status') not in ('complete', 'partial')
                or Path(supplement['sourceCandidates']).resolve() != candidates
                or Path(supplement['sourceSnapshot']).resolve() != snapshot):
            raise FormatError('control supplement belongs to a different source')
        for entry in supplement['controls']:
            file = (supplement_path / entry['path']).resolve()
            if not file.is_relative_to(supplement_path):
                raise FormatError('unsafe supplemental control path')
            control_paths.append(file)
    parameter_policy = None
    if profile_path:
        profile_path = Path(profile_path).resolve()
        if profile_path == output or profile_path.is_relative_to(output):
            raise FormatError('profile overlaps effect output')
        parameter_policy = read_json(profile_path)
        builds = {str(p['build']) for p in read_json(snapshot / 'probe.json')['packages']}
        if builds != {str(parameter_policy.get('sourceBuild'))}:
            raise FormatError('effect parameter profile does not cover the source build')
        if (parameter_policy.get('baseParameterSource') != 'functionParams'
                or not parameter_policy.get('id') or not parameter_policy.get('evidence')):
            raise FormatError('unsupported effect parameter profile')
    if output == snapshot or output.is_relative_to(snapshot) or snapshot.is_relative_to(output):
        raise FormatError('effect output overlaps the source snapshot')
    ensure_output(candidates, output)
    write_json(output / 'progress.json', {'status': 'running'})
    try:
        formula_path = snapshot / 'Assets/ResourcesAssets/Config/NewTable/element_formula.json'
        formulas = defaultdict(list)
        for index, row in enumerate(rows_of(read_json(formula_path))):
            formulas[row['id']].append({'expression': row['functionOutput'],
                'source': {'file': str(formula_path), 'pointer': f'/rows/{index}/functionOutput'}})
        override_path = snapshot / 'Assets/ResourcesAssets/Config/NewTable/skillsub_ele_value.json'
        overrides = (compile_parameter_overrides(rows_of(read_json(override_path)), override_path)
                     if override_path.exists() else None)
        database = (candidates / 'source-index.sqlite').resolve()
        # A read-only URI avoids schema changes and cache refresh while compiling.
        db = sqlite3.connect(database.as_uri() + '?mode=ro', uri=True)
        try:
            version = db.execute("SELECT value FROM meta WHERE key='version'").fetchone()
            if version != ('2',):
                raise FormatError('unsupported source index layout')
            scripts = {}
            for key, data in db.execute("SELECT key,data FROM objects WHERE type='MonoScript'"):
                value = json.loads(zlib.decompress(data))
                identity = (value.get('m_ClassName'), value.get('m_Namespace'), value.get('m_AssemblyName'))
                if key in scripts and scripts[key] != identity:
                    raise FormatError(f'conflicting MonoScript: {key}')
                scripts[key] = identity
            records, conflicts = {}, set()
            for source, key, script, data in db.execute('SELECT source,key,script,data FROM objects ORDER BY key,source'):
                cls = scripts.get(script, ('',))[0] or ''
                if not (cls.startswith('T') and cls.endswith('ElementParams')):
                    continue
                raw = json.loads(zlib.decompress(data))
                if key in records:
                    if records[key]['raw'] != raw or records[key]['class'] != cls:
                        conflicts.add(key)
                        records[key]['variants'].append({'source': source, 'class': cls, 'raw': raw})
                    records[key]['sources'].append(source)
                else:
                    records[key] = {'raw': raw, 'class': cls, 'sources': [source], 'variants': []}
            links = defaultdict(list)
            object_keys = {row[0] for row in db.execute('SELECT DISTINCT key FROM objects')}
            for source, owner, field, target, error in db.execute('SELECT source,owner,path,target,error FROM refs'):
                if owner not in records or field in ('/m_Script', '/m_GameObject'):
                    continue
                links[owner].append({'sourceFile': source, 'field': field, 'target': target,
                                     'error': error or ('reference-target-missing' if target and target not in object_keys else None)})
            nodes = []
            for key, record in records.items():
                node = compile_effect_node(key, record['class'], record['raw'], record['sources'], links[key], formulas, parameter_policy)
                if key in conflicts:
                    node['issues'].append({'code': 'source-object-conflict'})
                    node['status'] = 'unresolved-declaration'
                    node['selectedParameterTemplate'] = None
                    node['conflictingDeclarations'] = [
                        {'source': record['sources'][0], 'class': record['class'], 'raw': record['raw']},
                        *record['variants'],
                    ]
                nodes.append(node)
        finally:
            db.close()
        forms = []
        form_ids = set()
        for file in control_paths:
            control = read_json(file)
            for form in control.get('forms', []):
                if form['id'] in form_ids:
                    raise FormatError('duplicate supplemental source form')
                form_ids.add(form['id'])
                closure = sorted({obj['source']['object'] for obj in form.get('mechanicObjects', [])
                                  if obj['source']['object'] in records})
                forms.append({'form': form['id'], 'source': str(file), 'effectObjects': closure,
                    'eventDeclarations': [{key: event.get(key) for key in
                        ('id', 'source', 'sourceOrder', 'frame', 'endFrame', 'eventFrames', 'activation', 'scriptType', 'payload')}
                        for event in form.get('events', []) if 'Inject' in (event.get('scriptType') or {}).get('class', '')
                        or event.get('kind') == 'projectile-spawn'],
                    'activationPolicy': 'closure-membership-does-not-imply-execution', 'runtimeReady': False})
        report = {'kind': 'azpr-client-effect-compilation', 'schemaVersion': 1, 'status': 'partial',
            'sourceCandidates': str(candidates), 'sourceSnapshot': str(snapshot),
            'sourceSupplement': str(supplement_path) if supplement_path else None,
            'effectObjects': len(nodes), 'forms': len(forms),
            'kinds': dict(Counter(node['kind'] for node in nodes)),
            'issues': dict(Counter(i['code'] for node in nodes for i in node['issues'])),
            'formulaDefinitions': sum(map(len, formulas.values())),
            'linkedDeclarations': sum(not node['issues'] for node in nodes),
            'selectedBaseParameterTemplates': sum(node['selectedParameterTemplate'] is not None for node in nodes),
            'runtimeReadyEffects': 0, 'clientParityVerified': False,
            'completionMeaning': 'source-effect-formula-lifecycle-graph-not-final-damage-or-buff-runtime'}
        write_json(output / 'effects.json', {'schemaVersion': 1, 'nodes': nodes})
        write_json(output / 'form-effects.json', {'schemaVersion': 1, 'forms': forms})
        write_json(output / 'formulas.json', dict(formulas))
        if overrides is not None:
            write_json(output / 'parameter-overrides.json', overrides)
        parameter_results = []
        if (overrides and parameter_policy and parameter_policy.get('parameterOverrideSemantics') ==
                'element-skill-level-one-based-replace-including-zero'):
            by_element = defaultdict(list)
            for node in nodes:
                by_element[node['elementId']].append(node)
            for key, choices in overrides['entries'].items():
                element_id, skill_id, level = choices[0]['identity']
                if not all(type(v) is int and v > 0 for v in (element_id, skill_id, level)):
                    parameter_results.append({'identity': key, 'ready': False, 'reason': 'parameter-context-invalid'})
                    continue
                candidates_for_element = by_element.get(element_id, [])
                if not candidates_for_element:
                    parameter_results.append({'identity': key, 'ready': False, 'reason': 'parameter-element-source-missing'})
                for node in candidates_for_element:
                    parameter_results.append({'object': node['object'], 'identity': key,
                        **resolve_effect_parameters(node, overrides, skill_id, level)})
            write_json(output / 'resolved-parameters.json', {'schemaVersion': 1, 'contexts': parameter_results})
        report['resolvedParameterContexts'] = sum(row['ready'] for row in parameter_results)
        report['unresolvedParameterContexts'] = dict(Counter(row.get('reason') for row in parameter_results if not row['ready']))
        report['parameterOverrideRows'] = sum(map(len, overrides['entries'].values())) if overrides else 0
        report['parameterOverrideIssues'] = overrides['issues'] if overrides else {'parameter-table-missing': 1}
        report['seconds'] = round(time.perf_counter() - started, 3)
        write_json(output / 'report.json', report)
        lines = ['# 客户端效果编译中间层', '',
                 f"{len(nodes)} 个效果对象，{len(forms)} 个动作形态，{report['formulaDefinitions']} 条公式。",
                 '', '**当前已完成来源连接及指定参数上下文解析，完整伤害／Buff 运行编译尚未完成。**', '',
                 '| 效果类型 | 对象数 |', '| --- | ---: |']
        lines.extend(f'| {kind} | {count} |' for kind, count in report['kinds'].items())
        lines += ['', '## 待解来源差异', '', '| 问题 | 对象数 |', '| --- | ---: |']
        lines.extend(f'| {code} | {count} |' for code, count in report['issues'].items())
        lines += ['', '`effects.json` 保留实际对象地址、原字段、两套公式参数、引用边及生命周期声明；'
                  '`form-effects.json` 保存动作关联和注入／发射事件；`formulas.json` 保存本次表的公式及行路径。',
                  '', f"显式 profile 已选择 {report['selectedBaseParameterTemplates']} 个基础参数模板，仍需技能等级覆盖。",
                  '', f"`parameter-overrides.json` 编译 {report['parameterOverrideRows']} 条等级覆盖记录；"
                  f"`resolved-parameters.json` 在启用对应 profile 时保存 {report['resolvedParameterContexts']} 个已解析上下文。"
                  '重复键、对象缺失和未知模板保留失败，不提升为完整效果运行就绪。',
                  '', '对象冲突不选择候选，两套字段差异继续保留；没有把闭包成员或预加载资源当作命中，没有继承二测物魔乘区。'
                  '后续仍需把已确认语义适配到现有核心，并验证命中、取整、目标、触发和消退顺序。', '']
        (output / 'EFFECTS.md').write_text('\n'.join(lines), encoding='utf8')
        write_json(output / 'progress.json', {'status': 'complete', 'runtimeReady': False})
        return report
    except Exception as error:
        write_json(output / 'progress.json', {'status': 'failed', 'error': str(error)})
        raise
