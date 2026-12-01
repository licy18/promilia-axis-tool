"""Query the current decoded MMap for switch-energy elements and their source listeners."""
import json,re,sys
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts'))
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields

decoded=root/'work/cb3-cn-2451868/decoded'
graph=AzurObjects(next(decoded.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(decoded.glob('*vstring_vstring*')).read_bytes()))
schema=json.loads((root/'work/cb3-cn-0306/object-schema-v9.json').read_text(encoding='utf-8'))['types']
enums=re.findall(r'(?:public|private|internal) enum ([\w.]+)',(root/'work/cb3-cn-0306/code/dump/dump.cs').read_text(encoding='utf-8'))
enums.extend(['TSpElementParams.RecoverType','TSpElementParams.ESwitchEnergyPointType','TSpElementParams.ECDRecoveryType',
              'TSpElementParams.ERecoverTagType','TSpElementParams.ESPShareType','TElementParams.EKiBoApplyType'])
reader=NativeFields(graph,schema,{'int':[0x33f0190,0x6a6c680],'uint':[0x33f06b0,0x6a6d760],
  'bool':[0x33efc60,0x6a6ac30],'float':[0x33f0510,0x6a6d440],'long':[0x33f0260,0x6a6c9a0],
  'VString':[0x33f09b0,0x6a6c680],'array':0x6a6a690,'pointer':[0x33f0370,0x6a6c680],
  'UObjectId':0x33f0880,'MyFloat':0x6a6cef0,'MyVector3':0x6a6d0a0,'Vector3':0x6a6e7b0},enums)
rows=[o for o in graph.by_key.values() if o['type']=='ConfigTSpElementParams']
field=schema['ConfigTSpElementParams']['recoverType']
if field['type']!='TSpElementParams.RecoverType' or field['readerRva']!=0x33f0190:raise ValueError('Switch energy selector getter changed')
hits=[o for o in rows if graph.read(o['pointer']+field['offset'],'<i')[0]==2]
objects=[{'source':graph.identity(o),'data':reader.object(o['pointer'],o['type'])} for o in hits]
targets={o['source']['assetPath'] for o in objects}

def refs(value):
    if isinstance(value,dict):
        if value.get('assetPath') and value.get('null') is False:yield value['assetPath']
        for child in value.values():yield from refs(child)
    elif isinstance(value,list):
        for child in value:yield from refs(child)

parents=[];scanned=0
for o in graph.by_key.values():
    if o['type'] not in ['ConfigTTriggerElementParams','ConfigTBuffElementParams']:continue
    scanned+=1
    data=reader.object(o['pointer'],o['type'])
    linked=sorted(targets.intersection(refs(data)))
    if linked:parents.append({'source':graph.identity(o),'data':data,'switchEnergyTargets':linked})
out=root/'work/visual-continuation/switch-energy-elements-245-20261017.json'
out.write_text(json.dumps({'dataBuild':'2451868','mechanicsBuild':'2160028','source':'current decoded AzurConfig and VString',
  'schemaCache':'cb3-cn-0306/object-schema-v9; byte-identical core containers; unresolved fields retained',
  'spElementCount':len(rows),'parentTypesScanned':scanned,'elements':objects,'parents':parents,
  'runtimeBound':False},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'output':str(out),'spElements':len(rows),'selected':[o['data']['fields'].get('elementConfigId') for o in objects],
  'parents':[o['data']['fields'].get('elementConfigId') for o in parents],'scanned':scanned},ensure_ascii=False))
