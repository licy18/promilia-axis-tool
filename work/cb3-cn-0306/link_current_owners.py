"""Join current table entry declarations to current native controls."""
import json,sys
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parents[1]/'scripts'))
from client.action_intake import discover_owners,DEFAULT_MAPPING
from client.semantic import write_json
tables=root/'tables-2160028-native-language'
controls=root/'native-controls-2160028-v2'
table_report=json.loads((tables/'report.json').read_text())
control_report=json.loads((controls/'report.json').read_text())
if table_report['build']!=control_report['build']:raise ValueError('mixed source builds')
by_id={}
for record in control_report['records']:
    if record['skillId'] in by_id:raise ValueError('ambiguous control id')
    by_id[record['skillId']]=record
owners,issues=discover_owners(tables,DEFAULT_MAPPING)
out=root/'owner-entries-2160028-native-language'
if out.exists():raise ValueError('output exists')
out.mkdir()
matched=unmatched=entries=0
for owner in owners:
    for entry in owner['entries']:
        entry['nativeControls']=[by_id[i] for i in entry['controlSkillIds'] if i in by_id]
        entry['missingControlIds']=[i for i in entry['controlSkillIds'] if i not in by_id]
        matched+=len(entry['nativeControls']);unmatched+=len(entry['missingControlIds']);entries+=1
    write_json(out/'owners'/(owner['key'].replace(':','-')+'.json'),owner)
report={'build':table_report['build'],'owners':len(owners),'entries':entries,
        'matchedControlReferences':matched,'unmatchedControlReferences':unmatched,
        'entryParseIssues':sum(len(o['issues']) for o in owners),'issues':issues,
        'tables':str(tables),'controls':str(controls),'runtimeReady':False}
write_json(out/'report.json',report)
print(report)
