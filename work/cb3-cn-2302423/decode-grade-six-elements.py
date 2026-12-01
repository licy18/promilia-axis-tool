"""Decode current grade-declared initial elements without modifying runtime intake."""
import json,re,sys
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts'))
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields
base=root/'work/cb3-cn-2302423'
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
effects=read(base/'tables/Assets/ResourcesAssets/Config/NewTable/hero_grade_effect.json')
if effects['source']['build']!='2302423':raise ValueError('current grade table required')
row=next(r for r in effects['rows'] if r['id']==10101006 and r['heroId']==101010)
ids=[int(v) for v in row['gradeSkill'].split('|')]
decoded=base/'decoded'
graph=AzurObjects(next(decoded.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(decoded.glob('*vstring_vstring*')).read_bytes()))
schema=read(root/'work/cb3-cn-0306/object-schema-v9.json')['types']
enums=re.findall(r'(?:public|private|internal) enum ([\w.]+)',(root/'work/cb3-cn-0306/code/dump/dump.cs').read_text(encoding='utf-8'))
reader=NativeFields(graph,schema,{'int':[0x33f0190,0x6a6c680],'uint':[0x33f06b0,0x6a6d760],'bool':[0x33efc60,0x6a6ac30],
    'float':[0x33f0510,0x6a6d440],'long':[0x33f0260,0x6a6c9a0],'VString':[0x33f09b0,0x6a6c680],
    'array':0x6a6a690,'pointer':[0x33f0370,0x6a6c680],'UObjectId':0x33f0880,'MyFloat':0x6a6cef0,
    'MyVector3':0x6a6d0a0,'Vector3':0x6a6e7b0,'MyCurveKeyframeSize':32,'ConfigKeyframeSize':32},enums)
paths={graph.strings.get(item['assetPathId']):item for item in graph.by_key.values() if item['localId']==0}
queue=[f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{id}.asset' for id in ids]
objects=[];seen=set();missing=[]
def refs(value):
    if isinstance(value,dict):
        if 'assetPath' in value and value.get('null') is False:yield value
        for child in value.values():yield from refs(child)
    elif isinstance(value,list):
        for child in value:yield from refs(child)
while queue:
    path=queue.pop(0)
    if path in seen:continue
    seen.add(path)
    if len(seen)>128:raise ValueError('grade graph exceeded bounded element count')
    item=paths.get(path)
    if not item:missing.append(path);continue
    obj={'source':graph.identity(item),'data':reader.object(item['pointer'],item['type'])}
    objects.append(obj)
    for ref in refs(obj['data']):
        if '/Config/Battle/Element/' in (ref.get('assetPath') or '') and ref['localId']=='0':queue.append(ref['assetPath'])
out=root/'work/visual-continuation/grade-six-elements-2302423-20261016.json'
out.write_text(json.dumps({'dataBuild':'2302423','mechanicsBuild':'2160028','gradeEffectRow':row,
    'source':'current decoded AzurConfig and VString; current table declarations','objects':objects,'missing':missing},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'output':str(out),'objects':[{'id':o['data']['fields'].get('elementConfigId'),'type':o['source']['type'],
    'issues':o['data']['issues']} for o in objects],'missing':missing},ensure_ascii=False))
