"""Project a bounded semantic catalog from validated current tables."""
import json
from pathlib import Path
root = Path(__file__).resolve().parent
repo = root.parents[1]
tables = root / 'tables/Assets'
def read(name, language=False):
    path = tables / ('ResourcesLang/chs/Table' if language else 'ResourcesAssets/Config/NewTable') / (('lang_' if language else '')+name+'.json')
    doc = json.loads(path.read_text(encoding='utf-8'))
    if str(doc['source']['build']) != '2302423':
        raise ValueError('mixed planning source')
    return doc['rows']
heroes = {int(r['id']): r for r in read('hero')}
skills = {int(r['id']): r for r in read('skill')}
names = {str(r['id']): r['value'] for r in read('hero', True)}
skill_names = {str(r['id']): r['value'] for r in read('skill', True)}
levels = read('skill_level')
controls = json.loads((repo / 'work/cb3-cn-0306/native-controls-2160028-v2/report.json').read_text(encoding='utf-8'))
control_ids = {int(r['skillId']) for r in controls['records']}
decoded = json.loads((root / 'decoded/report.json').read_text(encoding='utf-8'))
config = next(r for r in decoded['records'] if '_azurconfig_' in r['logicalName'])
if config['sameDecodedBytesAs2243147'] is not True:
    raise ValueError('current control container not content-compatible')
catalog = {'sourceSnapshotId': 'cn-pc-2302423-planning',
           'fixturePath': 'work/cb3-cn-2302423/tables/report.json',
           'fixtureScope': 'semantic editing catalog; not executable character completeness',
           'sourceScope': '2302423 tables; byte-identical MMap controls; Unity media parity not established',
           'rulesetId': 'cn-pc-0.3.0.6', 'dataBuild': '2302423', 'mechanicsBuild': '2160028',
           'packageBuilds': {p: '2302423' for p in ['raw_base_package', 'raw_streaming_package', 'raw_nostreaming_package', 'default_package']},
           'characters': [],
           'calculationSupport': {'characterId': 101010, 'skillId': 10101012,
                                  'skillLevels': sorted(r['level'] for r in levels if r['skillId'] == 10101012 and r['heroRank'] == 0 and r['heroLevel'] <= 50),
                                  'evidence': 'skill_level rows for 10101012; explicit level50/rank0 reference'}}
for hero_id in [101010, 101003, 103002]:
    hero = heroes[hero_id]
    entries = []
    tokens = hero['skillList'].split('|')
    # Preserve existing ground inputs; Xiaoyu entry is a separately marked
    # conditional source action, not evidence that switch prerequisites passed.
    for slot in ([3, 1, 2, 4, 203] if hero_id == 101010 else [3, 1, 2, 4]):
        if slot == 1:
            skill_id = int(hero['attackSkill'])
            origin = {'kind': 'hero-entry', 'field': 'attackSkill', 'scope': 'input-candidate'}
        else:
            matched = [(i, t) for i, t in enumerate(tokens) if t.startswith(str(slot)+'#')]
            if len(matched) != 1:
                raise ValueError('ambiguous hero source slot')
            index, token = matched[0]
            skill_id = int(token.split('#')[1])
            origin = {'kind': 'hero-entry', 'field': 'skillList', 'tokenIndex': index, 'scope': 'input-candidate'}
            if slot == 203:
                origin.update(slot=203, scope='conditional-entry-candidate', activationPolicy='explicit-entry-reference')
        row = skills[skill_id]
        level = [r for r in levels if r['skillId'] == skill_id and r['level'] == 1]
        if len(level) != 1 or int(level[0]['subSkillId']) not in control_ids:
            raise ValueError('missing source control mapping')
        entries.append({'skillId': skill_id, 'controlId': int(level[0]['subSkillId']),
                        'name': skill_names[str(row['name'])]+('（入场）' if slot == 203 else ''), 'origin': origin,
                        'evidence': f'hero[{hero_id}]/{origin["field"]};skill[{skill_id}];skill_level[{level[0]["id"]}];lang_skill[{row["name"]}]',
                        'planningDurationFrames': 30})
    catalog['characters'].append({'ownerKey': f'hero:{hero_id}', 'characterId': hero_id,
                                   'name': names[str(hero['name'])], 'actions': entries})
output = repo / 'src/data/cn2302423PlanningCatalog.json'
if output.exists():
    prior=json.loads(output.read_text(encoding='utf-8'))
    if prior.get('sourceSnapshotId')==catalog['sourceSnapshotId']:
        catalog['calculationSupport']={**prior['calculationSupport'],**catalog['calculationSupport']}
catalog['calculationSupport']['entryReference']={'skillId':10101021,'sourceSlot':203,'referenceExecutionWindowMs':4000,
    'activationPolicy':'explicit-entry-reference','prerequisitesAssumedSatisfied':True}
catalog['calculationSupport']['skillLevelSlots']=[{
    'skillId':int(skill_id),'systemIndex':index,'label':['普攻','战技','星决技','入场技'][index],
    'name':skill_names[str(skills[int(skill_id)]['name'])],
    'levels':[{'level':row['level'],'sourceRowId':row['id'],'heroLevel':row['heroLevel'],'heroRank':row['heroRank']}
              for row in sorted((r for r in levels if r['skillId']==int(skill_id)),key=lambda r:r['level'])],
    'source':f'hero[101010].skillSystem[{index}];skill_level[skillId={skill_id}]'
} for index,skill_id in enumerate(heroes[101010]['skillSystem'].split('|')[:4])]
output.write_text(json.dumps(catalog, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
(root / 'planning-catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(json.dumps({'characters': len(catalog['characters']), 'actions': sum(len(c['actions']) for c in catalog['characters']),
                  'output': str(output)}, ensure_ascii=False))
