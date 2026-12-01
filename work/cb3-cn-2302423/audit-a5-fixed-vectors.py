"""Reproducible source-field audit; no runtime admission inference."""
import copy,importlib.util,json,sys
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts'))
from client.azur_objects import AzurObjects
from client.native_fields import NativeFields
read=lambda p:json.loads((root/p).read_text(encoding='utf-8'))
spec=importlib.util.spec_from_file_location('supplement_vectors',root/'scripts/client-vector-schema.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
kind='ConfigKeyFrameData_InjectToTargetBehaviorV2Data'
schema={'types':{kind:copy.deepcopy(read('work/cb3-cn-0306/object-schema-v9.json')['types'][kind])}}
schema=module.supplement(schema,Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll'))
graph=AzurObjects.__new__(AzurObjects)
graph.data=(root/'work/cb3-cn-2302423/decoded/rd_assets_resourcesassets_config_vstring_azurconfig_azurconfig_bytes.decoded.bin').read_bytes()
graph.strings={}
reader=NativeFields(graph,schema['types'],{'int':0x33f0190,'float':0x33f0510,'MyVector3':0x6a6d0a0})
program=next(p for p in read('work/cb3-cn-0306/xiaoyu-101010/action-programs.json')['programs'] if p['controlId']==10101005 and p['formIndex']==0)
windows=[]
for instruction in program['instructions']:
    if instruction['behaviorType']!='ConfigInjectToTargetBehaviorV2Data':continue
    frames=[reader.object(frame['sourcePointer'],kind) for frame in instruction['fields']['keyFrameDatas']]
    if any(f['issues'] for f in frames):raise ValueError('fixed vector source unresolved')
    if [f['fields']['frame'] for f in frames]!=[f['fields']['frame'] for f in instruction['fields']['keyFrameDatas']]:raise ValueError('source frame mismatch')
    windows.append({'ordinal':instruction['ordinal'],'sourceKey':instruction['sourceKey'],'startFrame':instruction['startFrame'],'frames':frames})
result={'dataBuild':'2302423','scope':'source vector fields only; own-mark admission still unresolved',
        'pointerHeaderSize':4120,'schema':schema,'windows':windows}
out=root/'work/visual-continuation/a5-fixed-vector-source-20261016.json'
out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'windows':len(windows),'firstWindow':windows[0]},ensure_ascii=False))
