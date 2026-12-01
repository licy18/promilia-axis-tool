"""Decode source track-group triples without guessing their runtime meaning."""
import gzip,json,sys
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts'))
from client.azur_objects import AzurObjects
from client.native_fields import NativeFields

base=root/'work/cb3-cn-0306'
schema=json.loads((base/'object-schema-v9.json').read_text(encoding='utf8'))['types']
# Existing object records supply their exact source pointers; no directory rebuild.
graph=AzurObjects.__new__(AzurObjects)
graph.data=next((base/'decoded-2160028-v2').glob('*azurconfig_azurconfig*')).read_bytes()
reader=NativeFields(graph,schema,{'array':0x6a6a690,'Vector3IntSize':12})
records=[]
with gzip.open(base/'xiaoyu-101010/objects.jsonl.gz','rt',encoding='utf8') as stream:
    for line in stream:
        obj=json.loads(line)
        if obj['source']['type']!='ConfigTrackGroupSelectBehaviorData':continue
        field=schema[obj['source']['type']]['conditions']
        records.append({'source':obj['source'],'sourcePointer':obj['data']['sourcePointer'],
            'conditions':reader.field(obj['data']['sourcePointer']+field['offset'],field,()),
            'defaultSelectGroup':obj['data']['fields']['defaultSelectGroup'],
            'functionParam':obj['data']['fields']['functionParam']})
out=root/'work/visual-continuation/track-group-conditions-20261016.json'
out.write_text(json.dumps({'build':'2160028','scope':'source triples only; runtime selection not yet bound',
    'layoutEvidence':{'arrayGetterRva':'0x7625d90','elementReaderRva':'0x6a6e580','stride':12},'records':records},ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'count':len(records),'records':records},ensure_ascii=False))
