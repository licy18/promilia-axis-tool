"""从已导出的只读对象索引补编译指定控制器。"""
import time
from pathlib import Path
from .action_compiler import compile_control
from .formats import FormatError
from .intake import ensure_output
from .semantic import read_json, write_json
from .source_graph import SourceGraph


def compile_control_supplement(candidates: Path, output: Path, control_ids):
    started = time.perf_counter()
    candidates, output = candidates.resolve(), output.resolve()
    if not control_ids or any(type(v) is not int or v <= 0 for v in control_ids):
        raise FormatError('positive control IDs required')
    catalog = read_json(candidates / 'action-catalog.json')
    snapshot = Path(catalog['snapshot']).resolve()
    ensure_output(snapshot, output)
    ensure_output(candidates, output)
    graph = SourceGraph.open_readonly(candidates / 'source-index.sqlite')
    controls = []
    issues = []
    try:
        for identifier in sorted(set(control_ids)):
            control = compile_control(graph, identifier)
            relative = f'controls/{identifier}.json'
            write_json(output / relative, control)
            controls.append({'controlSkillId': identifier, 'path': relative})
            issues += [{'controlSkillId': identifier, **issue} for issue in control['issues']]
            issues += [{'controlSkillId': identifier, 'form': form['id'], **issue}
                       for form in control['forms'] for issue in form['issues']]
            issues += [{'controlSkillId': identifier, 'code': 'missing-source-object', 'object': obj}
                       for obj in control['missingObjects']]
    finally:
        graph.close()
    report = {'kind': 'azpr-client-control-supplement', 'schemaVersion': 1,
              'sourceCandidates': str(candidates), 'sourceSnapshot': str(snapshot),
              'controls': controls, 'issues': issues, 'runtimeReady': False,
              'status': 'partial' if issues else 'complete',
              'seconds': round(time.perf_counter() - started, 3)}
    write_json(output / 'report.json', report)
    return report
