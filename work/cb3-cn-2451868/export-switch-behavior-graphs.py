"""Read current hero main/leave graphs from exact manifest slices, retaining full source."""
import json,sys,zlib
from pathlib import Path
sys.dont_write_bytecode=True
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts'))
from client.formats import detect_payload
from client.intake import configure_unity,json_compatible
import UnityPy
configure_unity(json.loads((root/'scripts/client/profiles/cn-0306-format.json').read_text(encoding='utf-8')))
probe=json.loads((root/'work/cb3-cn-2451868/probe/probe.json').read_text(encoding='utf-8'))
names={'d_assets_resourcesassets_config_battle_behaviortree_ast_behavior_hero_main',
       'd_assets_resourcesassets_config_battle_behaviortree_ast_behavior_hero_leave'}
rows=[r for r in probe['records'] if r['logicalPath'] in names]
if len(rows)!=len(names):raise ValueError('Current graph source missing or duplicated')
objects=[]
for record in rows:
    path=Path(record['packageDir'])/record['file']
    with path.open('rb') as stream:stream.seek(record['offset']);data=stream.read(record['size'])
    if len(data)!=record['size'] or zlib.crc32(data)!=record['sliceCrc32']:raise ValueError('Current graph source changed')
    kind,payload,key=detect_payload(data)
    if kind!='unity':raise ValueError('Graph payload is not a bound Unity format')
    environment=UnityPy.load(payload)
    for obj in environment.objects:
        if obj.type.name=='MonoBehaviour':
            objects.append({'logicalName':record['logicalPath'],'packageBuild':record['build'],'source':record,
              'pathId':str(obj.path_id),'data':json_compatible(obj.read_typetree())})
out=root/'work/visual-continuation/switch-behavior-graphs-245-20261017.json'
out.write_text(json.dumps({'sourceSnapshotId':'cn-pc-2451868-planning','objects':objects,'runtimeBound':False},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'output':str(out),'objects':[{'name':o['logicalName'],'pathId':o['pathId'],'keys':list(o['data'])} for o in objects]},ensure_ascii=False))
