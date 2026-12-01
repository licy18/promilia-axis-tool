"""Read current Unity battle configuration for switch-state source evidence."""
import sys,json,zlib
from pathlib import Path

sys.dont_write_bytecode=True
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts'))
sys.path.insert(0,'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from client.formats import detect_payload
from client.intake import configure_unity,json_compatible
import UnityPy

configure_unity(json.loads((root/'scripts/client/profiles/cn-0306-format.json').read_text(encoding='utf-8')))
terms=('battleconfig','battle_config','battleconfigdata','globalbattle')
manifest=parse_manifest(Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/default_package'),resolve_terms=terms)
hits=list(manifest.iter_bundle_hits(terms))
if not hits:raise ValueError('No current battle-config bundle candidate; inspect current names before retrying')
if len(hits)>12:raise ValueError('Battle-config bundle query too broad')
records=[]
for index,name in hits:
    raw,info=manifest.bundle_bytes(index),manifest.bundle_info(index)
    if zlib.crc32(raw)!=info['fileCRC']:raise ValueError('Current manifest slice CRC mismatch')
    kind,payload,_=detect_payload(raw)
    if kind!='unity':raise ValueError('Expected Unity battle configuration')
    environment=UnityPy.load(payload)
    for obj in environment.objects:
        if obj.type.name!='MonoBehaviour':continue
        data=json_compatible(obj.read_typetree())
        if not any(key in data for key in ['maximumSwitchEnergy','defaultSwitchEnergy','switchStateTime']):continue
        records.append({'logicalName':name,'pathId':str(obj.path_id),'source':info,'data':data})
output=root/'work/visual-continuation/switch-config-current-20261017.json'
output.write_text(json.dumps({'packageBuild':manifest.package_version,'source':'current default_package manifest slices','objects':records},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'packageBuild':manifest.package_version,'candidates':[name for _,name in hits],'objects':len(records),
    'switchConfig':[{key:value for key,value in row['data'].items() if any(term in key.lower() for term in ['switch','dashduration','shareenergy'])} for row in records]},ensure_ascii=False))
