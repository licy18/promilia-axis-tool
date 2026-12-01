"""Rebuild current skill text by table-scoped IDs and audit old language impact."""
import json, sys
from pathlib import Path
root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parents[1] / 'scripts'))
from client.semantic import read_json, write_json
from client.action_intake import discover_owners, DEFAULT_MAPPING

current = root / 'tables-2160028-native-language'
previous = root / 'tables-2160028-final'
old_lang = Path('C:/PC2/Codex/AzPr/work/cn-pc-knowledge-20260915/pre-native-language-backup-20260915/chs/Table')
lang = current / 'Assets/ResourcesLang/chs/Table'
config = 'Assets/ResourcesAssets/Config/NewTable'
out = root / 'skill-language-impact'

def rows(base, name):
    return read_json(base / (name + '.json'))['rows']

def index(base, name):
    path = base / ('lang_' + name + '.json')
    return {str(r['id']):r['value'] for r in read_json(path)['rows']} if path.exists() else {}

unchanged = 0
for path in (current / config).glob('*.json'):
    a,b = read_json(path),read_json(previous / config / path.name)
    for key in ('fields','rows','rowCount'):
        if a[key] != b[key]: raise ValueError('configuration changed: '+path.name)
    unchanged += 1

names = index(lang, 'skill')
texts,old_texts = index(lang,'skill_level'),index(old_lang,'skill_level')
skills = {r['id']:r for r in rows(current/config,'skill')}
projections,changed,missing = [],[],[]
for row in rows(current/config,'skill_level'):
    fields = {}
    for field in ('skillDescribe','skillDescribeDetail','skillSpecialDesc','name'):
        refs = str(row.get(field) or '').split('|')
        resolved = []
        for ref in refs:
            if not ref or ref == '0':
                resolved.append({'id':ref,'text':None,'status':'empty'})
                continue
            text = texts.get(ref)
            resolved.append({'id':ref,'text':text,'status':'resolved' if text is not None else 'missing'})
            item = {'rowId':row['id'],'skillId':row['skillId'],'level':row['level'],'field':field,'id':ref}
            if text is None: missing.append(item)
            if text != old_texts.get(ref): changed.append({**item,'before':old_texts.get(ref),'after':text})
        fields[field] = resolved
    projections.append({'rowId':row['id'],'skillId':row['skillId'],'level':row['level'],
        'skillName':names.get(str(skills.get(row['skillId'],{}).get('name'))),
        'fields':fields,'valueSource':row.get('value')})

old_owners,_ = discover_owners(previous, DEFAULT_MAPPING)
new_owners,_ = discover_owners(current, DEFAULT_MAPPING)
affected_skills = {r['skillId'] for r in changed}
owners = []
for old,new in zip(old_owners,new_owners):
    if old['key'] != new['key']: raise ValueError('owner identity changed')
    def bindings(owner):
        return [{k:e[k] for k in ('skillId','level','field','controlSkillIds','controlMapping')} for e in owner['entries']]
    if bindings(old) != bindings(new): raise ValueError('action binding changed')
    affected = sorted({e['skillId'] for e in new['entries']} & affected_skills)
    owners.append({'key':new['key'],'name':new['name'],'affectedSkillIds':affected})
write_json(out/'skill-texts.json',{'build':'2160028','language':'chs','source':str(lang),
    'rows':projections,'runtimeReady':False})
write_json(out/'changed-references.json',changed)
write_json(out/'missing-references.json',missing)
write_json(out/'owners.json',owners)
report={'build':'2160028','unchangedConfigTables':unchanged,'skillLevelRows':len(projections),
    'changedTextReferences':len(changed),'affectedSkills':len(affected_skills),'missingTextReferences':len(missing),
    'ownersWithChangedSkillText':{kind:sum(o['key'].startswith(kind+':') and bool(o['affectedSkillIds']) for o in owners) for kind in ('hero','kibo')},
    'ownerActionBindingsUnchanged':len(owners),'combatRuntimeReady':False}
report['missingDescriptionReferences'] = sum(r['field'] != 'name' for r in missing)
report['missingLevelLabelReferences'] = sum(r['field'] == 'name' for r in missing)
write_json(out/'report.json',report)
print(json.dumps(report,ensure_ascii=False))
