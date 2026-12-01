"""Compare exported rows by source keys, retaining full changed row evidence."""
import json
from pathlib import Path
root = Path(__file__).resolve().parent
old_root = root.parent / 'cb3-cn-2243147/tables/Assets'
new_root = root / 'tables/Assets'
result = {'baseline': '2243147', 'current': '2302423', 'unchangedTables': 0,
          'changed': [], 'added': [], 'removed': []}
old_files = {p.relative_to(old_root).as_posix(): p for p in old_root.rglob('*.json')}
new_files = {p.relative_to(new_root).as_posix(): p for p in new_root.rglob('*.json')}
for name in sorted(old_files.keys() | new_files.keys()):
    if name not in old_files:
        result['added'].append(name)
        continue
    if name not in new_files:
        result['removed'].append(name)
        continue
    old = json.loads(old_files[name].read_text(encoding='utf-8'))
    new = json.loads(new_files[name].read_text(encoding='utf-8'))
    if old['rows'] == new['rows'] and old.get('fields') == new.get('fields'):
        result['unchangedTables'] += 1
        continue
    key = next((k for k in ['id', 'Id', 'ID', 'lv', 'title']
                if all(k in r for r in old['rows'] + new['rows'])
                and all(len({json.dumps(r[k]) for r in rows}) == len(rows) for rows in [old['rows'], new['rows']])), None)
    before = {json.dumps(r[key]) if key else str(i): r for i, r in enumerate(old['rows'])}
    after = {json.dumps(r[key]) if key else str(i): r for i, r in enumerate(new['rows'])}
    diffs = [{'key': json.loads(k) if key else k, 'before': before.get(k), 'after': after.get(k)}
             for k in sorted(before.keys() | after.keys()) if before.get(k) != after.get(k)]
    result['changed'].append({'path': name, 'keyField': key, 'differences': diffs,
                              'oldFields': old.get('fields'), 'newFields': new.get('fields')})
(root / 'table-row-diff.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
print('Unchanged:', result['unchangedTables'], 'Changed:', len(result['changed']),
      'Added:', len(result['added']), 'Removed:', len(result['removed']))
for entry in result['changed']:
    print(entry['path'], len(entry['differences']))
