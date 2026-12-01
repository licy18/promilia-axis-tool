"""Decode loadout controls from the current client, preserving unresolved fields."""
import json,re,sys,zlib
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts'))
sys.path.insert(0,'C:/Codex/AzPr Extractor/scripts')
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields
from client.formats import detect_payload
from client.intake import configure_unity,json_compatible
from azpr_compact_manifest import parse_manifest
import UnityPy

base=Path(__file__).resolve().parent
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
rows=lambda name:read(base/f'tables/Assets/ResourcesAssets/Config/NewTable/{name}.json')['rows']
catalog=read(root/'src/data/cnPlanningLoadoutCatalog.json')
if catalog['dataBuild']!='2302423':raise ValueError('current loadout source required')
decoded=base/'decoded'
graph=AzurObjects(next(decoded.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(decoded.glob('*vstring_vstring*')).read_bytes()))
schema=read(root/'work/cb3-cn-0306/object-schema-v9.json')['types']
enums=re.findall(r'(?:public|private|internal) enum ([\w.]+)',(root/'work/cb3-cn-0306/code/dump/dump.cs').read_text(encoding='utf-8'))
reader=NativeFields(graph,schema,{'int':[0x33f0190,0x6a6c680],'uint':[0x33f06b0,0x6a6d760],'bool':[0x33efc60,0x6a6ac30],
    'float':[0x33f0510,0x6a6d440],'long':[0x33f0260,0x6a6c9a0],'VString':[0x33f09b0,0x6a6c680],
    'array':0x6a6a690,'pointer':[0x33f0370,0x6a6c680],'UObjectId':0x33f0880,'MyFloat':0x6a6cef0,
    'MyVector3':0x6a6d0a0,'Vector3':0x6a6e7b0,'MyCurveKeyframeSize':32,'ConfigKeyframeSize':32},enums)
by_key={(graph.strings.get(item['assetPathId']),str(item['localId'])):item for item in graph.by_key.values()}
objects={}
def refs(value):
    if isinstance(value,dict):
        if 'assetPath' in value and value.get('null') is False:yield value
        for child in value.values():yield from refs(child)
    elif isinstance(value,list):
        for child in value:yield from refs(child)

skill_ids={int(token.split('#')[1]) for row in rows('accessory_set') for token in row['skill'].split('|')}
skill_ids.update(r['skillId'] for r in catalog['tables']['skill_entry'] if r['skillId'])
control_ids=sorted({r['subSkillId'] for r in catalog['tables']['skill_level'] if r['skillId'] in skill_ids})
controls=[]
for control_id in control_ids:
    path=f'Assets/ResourcesAssets/Config/Battle/SkillList/skill_control_{control_id}.asset'
    queue=[(path,'0')];seen=set();missing=[]
    while queue:
        key=queue.pop(0)
        if key in seen:continue
        seen.add(key)
        if len(seen)>1024:raise ValueError(f'loadout closure exceeded bound: {control_id}')
        item=by_key.get(key)
        if not item:missing.append({'assetPath':key[0],'localId':key[1]});continue
        if key not in objects:objects[key]={'source':graph.identity(item),'data':reader.object(item['pointer'],item['type'])}
        for ref in refs(objects[key]['data']):
            if '/Battle/' in (ref.get('assetPath') or ''):queue.append((ref['assetPath'],str(ref['localId'])))
    controls.append({'controlId':control_id,'source':objects.get((path,'0'),{}).get('source'),
        'objectKeys':[p+'|'+local for p,local in sorted(seen) if (p,local) in objects],'missing':missing})

configure_unity(read(root/'scripts/client/profiles/cn-0306-format.json'))
manifest=parse_manifest(Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/default_package'),resolve_terms=('elementformulaconfig',))
hits=list(manifest.iter_bundle_hits(('elementformulaconfig',)))
if len(hits)!=1 or str(manifest.package_version)!='2302423':raise ValueError('current formula bundle missing or ambiguous')
index,name=hits[0];raw,info=manifest.bundle_bytes(index),manifest.bundle_info(index)
if zlib.crc32(raw)!=info['fileCRC']:raise ValueError('formula bundle slice differs from current manifest')
kind,data,_=detect_payload(raw)
if kind!='unity':raise ValueError('current formulas require a Unity bundle')
programs=[]
for obj in UnityPy.load(data).objects:
    if obj.type.name!='MonoBehaviour':continue
    for row in json_compatible(obj.read_typetree()).get('array',[]):programs.append({**row,'build':'2160028'})
out=base/'loadout-native-sources-2302423.json'
out.write_text(json.dumps({'dataBuild':'2302423','mechanicsBuild':'2160028','sourceSnapshotId':catalog['sourceSnapshotId'],
    'source':'current decoded AzurConfig/VString and current manifest formula bundle','formulaSource':info,
    'controls':controls,'objects':list(objects.values()),'formulaPrograms':programs},ensure_ascii=False),encoding='utf-8')
print(json.dumps({'output':str(out),'controls':len(controls),'objects':len(objects),'formulas':len(programs),
    'missingControls':[c['controlId'] for c in controls if c['missing']]}))
