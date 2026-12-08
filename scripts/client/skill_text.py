"""同容器技能文本投影。显示参数不作为战斗公式输入。"""
import re
from .formats import FormatError
from .semantic import read_json


def preview_cn_skill_description(text, values):
    """CN 0.3.0.6 skillLevelTpl + lang.get; explicit display adapter only."""
    if text is None:
        return {'status':'missing','text':None,'remainingPlaceholders':[]}
    source = text.replace(' ', '\u00a0')
    replacements = {}
    stopped = None
    for slot,value in enumerate(values):
        if '{'+str(slot)+'}' not in source:
            stopped = slot
            break
        if value != '':
            replacements[str(slot)] = value
    # Lua pairs ordering is unspecified. Values containing placeholders could
    # trigger recursive replacement, so preserve those as unresolved.
    if any(re.search(r'\{\d+\}',value) for value in replacements.values()):
        return {'status':'unresolved-replacement-order','text':None,'remainingPlaceholders':[]}
    rendered = re.sub(r'\{(\d+)\}',lambda m: replacements.get(m[1],m[0]),source)
    remaining = sorted({int(x) for x in re.findall(r'\{(\d+)\}',rendered)})
    return {'status':'partial' if remaining else 'resolved','text':rendered,
            'remainingPlaceholders':remaining,'stoppedAtAbsentPlaceholder':stopped}


def add_cn_display_previews(projection):
    projection['displaySemantics'] = 'cn-0.3.0.6-skillLevelTpl'
    projection['observedInGame'] = False
    for row in projection['rows']:
        row['displayPreview'] = {
            field:[preview_cn_skill_description(item['text'],row['displayValueSlots']) for item in row['fields'][field]]
            for field in ('skillDescribe','skillDescribeDetail')}
    return projection


def compile_skill_texts(snapshot, language='chs'):
    base = snapshot / 'Assets'
    paths = [base / 'ResourcesAssets/Config/NewTable' / (name + '.json')
             for name in ('skill', 'skill_level')]
    paths += [base / 'ResourcesLang' / language / 'Table' / ('lang_' + name + '.json')
              for name in ('skill', 'skill_level')]
    documents = [read_json(p) for p in paths]
    sources = [d.get('source', {}) for d in documents]
    for source, expected_language in zip(sources, (None, None, language, language)):
        if (source.get('directory') != 'native-table-data' or
                source.get('language') != expected_language or
                not all(source.get(k) for k in ('build','container','strings'))):
            raise FormatError('skill text requires native table and language provenance')
    if len({(s['build'],s['container'],s['strings']) for s in sources}) != 1:
        raise FormatError('skill text sources use different native containers')

    def indexed(document):
        result = {}
        for row in document['rows']:
            key = row.get('id')
            if isinstance(key, bool) or not isinstance(key, (str, int)):
                raise FormatError('skill text id must be an exact integer or string')
            key = str(key)
            if key in result:
                raise FormatError('duplicate skill text source id: ' + key)
            result[key] = row
        return result

    skills, levels, names, texts = map(indexed, documents)
    issues, output = [], []
    def resolve(reference, lookup, context):
        key = str(reference) if reference is not None else ''
        if key in ('', '0'):
            return {'id':key,'status':'empty','text':None}
        row = lookup.get(key)
        if row is None or not isinstance(row.get('value'), str):
            issues.append({**context,'code':'language-reference-missing','id':key})
            return {'id':key,'status':'missing','text':None}
        return {'id':key,'status':'resolved','text':row['value']}

    for row in levels.values():
        context = {'rowId':row['id'],'skillId':row['skillId'],'level':row['level']}
        skill = skills.get(str(row['skillId']))
        if skill is None:
            issues.append({**context,'code':'skill-row-missing'})
        name = resolve((skill or {}).get('name'), names, {**context,'field':'skillName'})
        fields = {}
        for field in ('skillDescribe','skillDescribeDetail','skillSpecialDesc','name'):
            # Preserve empty slots; removing one shifts every later label.
            refs = str(row.get(field) or '').split('|')
            fields[field] = [resolve(ref, texts, {**context,'field':field,'slot':i}) for i,ref in enumerate(refs)]
        value_source = row.get('value')
        values = str(value_source).split('|') if value_source is not None else []
        placeholders = sorted({int(token) for field in ('skillDescribe','skillDescribeDetail','skillSpecialDesc')
                               for item in fields[field] for token in re.findall(r'\{(\d+)\}', item['text'] or '')})
        for slot in placeholders:
            if slot >= len(values) or values[slot] == '':
                issues.append({**context,'code':'display-value-slot-missing','slot':slot})
        output.append({**context,'skillName':name,'fields':fields,'valueSource':value_source,
                       'displayValueSlots':values,'placeholderIndices':placeholders})
    return {'kind':'native-skill-text-projection','schemaVersion':1,'build':sources[0]['build'],
            'language':language,'sources':[str(p) for p in paths], 'rows':output,'issues':issues,
            'rowCount':len(output),'runtimeReady':False,'valuesAreCombatParameters':False}
