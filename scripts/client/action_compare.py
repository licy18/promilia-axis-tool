"""独立对照旧动作产物，仅验证重叠静态字段，不参与候选生成。"""
from __future__ import annotations

from .formats import safe_child
from .semantic import read_json, write_json


def compare_actions(candidates, baseline, output):
    report_path = candidates / 'report.json'
    stamp = report_path.stat()
    report = read_json(report_path)
    if report.get('status') not in ('complete', 'partial'):
        raise ValueError('candidate generation is still running or incomplete; compare after it finishes')
    catalog = read_json(candidates / 'action-catalog.json')
    old = read_json(baseline)
    expected = [*old.get('controlBindings', []), *old.get('actionVariantControlBindings', [])]
    if not expected:
        raise ValueError('baseline has no controlBindings/actionVariantControlBindings')
    actual = {item['controlSkillId']: read_json(safe_child(candidates, item['path'])) for item in catalog['controls']}
    inventory_only = set()
    if catalog.get('unassignedInventory'):
        for item in read_json(safe_child(candidates, catalog['unassignedInventory']))['controls']:
            sid = item['controlSkillId']
            if sid not in actual:
                actual[sid] = item
                inventory_only.add(sid)
    matches, differences, absent, seen, inventory_matches = [], [], [], set(), []
    for control in expected:
        sid = control['controlSkillId']
        for variant in control.get('variants', []):
            index = variant['subSkillIndex']
            identity = f'{sid}:{index}'
            if identity in seen:
                continue
            seen.add(identity)
            current = next((f for f in actual.get(sid, {}).get('forms', []) if f['subSkillIndex'] == index), None)
            if current is None:
                absent.append(identity)
                continue
            wanted = {'frameRate': control.get('frameRate'), 'playerSkillId': variant.get('playerSkillId'),
                      'timelineLengths': variant.get('frameCounts')}
            got = {key: current.get(key) for key in wanted}
            if wanted == got:
                matches.append(identity)
                if sid in inventory_only:
                    inventory_matches.append(identity)
            else:
                differences.append({'form': identity, 'expected': wanted, 'actual': got})
    result = {'kind': 'azpr-action-static-comparison', 'baseline': str(baseline),
              'status': 'differences' if differences or absent else 'matched-overlap', 'runtimeReady': False,
              'fields': ['frameRate', 'playerSkillId', 'timelineLengths'],
              'matchedForms': len(matches), 'differentForms': len(differences), 'missingForms': len(absent),
              'inventoryOnlyMatches': inventory_matches,
              'matches': matches, 'differences': differences, 'missing': absent,
              'note': '基线只用于生成后对照；未对照伤害、有效占用、输入选择或实测执行顺序。'}
    after = report_path.stat()
    if (stamp.st_size, stamp.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
        raise ValueError('candidate generation changed during comparison; retry after it finishes')
    write_json(output / 'comparison.json', result)
    return result
