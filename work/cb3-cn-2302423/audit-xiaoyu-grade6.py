"""Audit current special-heavy consumption sources without inferring admission."""
import importlib.util,json,re,sys
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts'))
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields
d=root/'work/cb3-cn-2302423/decoded'
g=AzurObjects(next(d.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(d.glob('*vstring_vstring*')).read_bytes()))
schema=json.loads((root/'work/cb3-cn-0306/object-schema-v9.json').read_text(encoding='utf8'))['types']
spec=importlib.util.spec_from_file_location('supplement_fields',root/'scripts/client-vector-schema.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
proof=module.supplement({'types':{'ConfigConsumeElementEffect':schema['ConfigConsumeElementEffect']}},Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll'))
assert proof['retBoundedIdentitySupplements'], 'native refund target getter no longer matches'
enums=re.findall(r'(?:public|private|internal) enum ([\w.]+)',(root/'work/cb3-cn-0306/code/dump/dump.cs').read_text(encoding='utf8'))
reader=NativeFields(g,schema,{'int':[0x33f0190,0x6a6c680],'uint':[0x33f06b0,0x6a6d760],'bool':[0x33efc60,0x6a6ac30],
    'float':[0x33f0510,0x6a6d440],'long':[0x33f0260,0x6a6c9a0],'VString':[0x33f09b0,0x6a6c680],
    'array':0x6a6a690,'pointer':[0x33f0370,0x6a6c680],'UObjectId':0x33f0880,'MyFloat':0x6a6cef0,'MyVector3':0x6a6d0a0,'Vector3':0x6a6e7b0},enums)
ids={750,799,101010210,101010218,101010219,101010220,101010222,101010223,101010226}
objects=[]
for obj in g.by_key.values():
    path=g.strings.get(obj['assetPathId'])
    if obj['localId']==0 and any(path.endswith(f'/ast_{eid}.asset') for eid in ids):
        objects.append({'source':{**obj,'localId':str(obj['localId']),'assetPath':path},'data':reader.object(obj['pointer'],obj['type'])})
result={'dataBuild':'2302423','scope':'source fields only; runtime admission not inferred',
        'identityGetterProof':proof['retBoundedIdentitySupplements'],'objects':objects}
out=root/'work/visual-continuation/xiaoyu-grade6-consume-source-20261016.json'
out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
for obj in objects:
    if obj['data']['fields'].get('elementConfigId') in (101010218,101010219,101010220):
        print(json.dumps(obj,ensure_ascii=False))
