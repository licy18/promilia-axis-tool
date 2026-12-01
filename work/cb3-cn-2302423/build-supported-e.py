"""Preserve the verified E subset, rebinding only content-checked table provenance."""
import copy
import json
from pathlib import Path
root = Path(__file__).resolve().parent
repo = root.parents[1]
old = repo / 'work/cb3-cn-2243147/xiaoyu-e-input.json'
value = json.loads(old.read_text(encoding='utf-8'))
diff = json.loads((root / 'table-row-diff.json').read_text(encoding='utf-8'))
if diff['added'] or diff['removed'] or any(r['path'] not in ['ResourcesAssets/Config/NewTable/words.json', 'ResourcesLang/chs/Table/lang_words.json'] for r in diff['changed']):
    raise ValueError('E dependencies changed; source rebinding prohibited')
decoded = json.loads((root / 'decoded/report.json').read_text(encoding='utf-8'))
if not all(r['sameDecodedBytesAs2243147'] is True for r in decoded['records'] if '_azurconfig_' in r['logicalName'] or '_sodata_' in r['logicalName']):
    raise ValueError('mechanics containers changed')
snapshot = value['gameData']['sourceSnapshot']
snapshot.update(id='cn-pc-2302423-planning', dataBuild='2302423',
                packageBuilds={p: '2302423' for p in snapshot['packageBuilds']},
                evidence=['work/cb3-cn-2302423/decoded/report.json', 'work/cb3-cn-2302423/table-row-diff.json'],
                scope='current same-content E subset; explicit stationary reference panel; no Unity media parity')
for bundle in value['gameData']['heroBundles'] + [value['cnCombatContract']['nativeSkillBindings']['catalog']]:
    bundle['sourceSnapshotId'] = snapshot['id']
    bundle['skills'] = [s for s in bundle['skills'] if s['skillId'] == 10101012]
value['cnCombatContract']['sourceSnapshotId'] = snapshot['id']
value['project']['metadata'] = {'scope': '小玉E已选择来源注入的参考计算，非完整技能/角色验收',
                              'assumptions': ['静止单目标、默认命中、50级零弦、技能1级、不暴击', '执行窗口4800ms是参考场景，非已验证真实占轴', '无装备、无光印记，未选择或未处理行为保留诊断']}
value['project']['id'] = 'planning-e-supported-reference'
value['project']['name'] = '小玉落花影支持子集参考'
output = repo / 'src/data/cnPlanningSupportedE.json'
if output.exists():
    raise ValueError('supported input already exists')
output.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
(root / 'supported-e-input.json').write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print('supported E template bytes', output.stat().st_size)
