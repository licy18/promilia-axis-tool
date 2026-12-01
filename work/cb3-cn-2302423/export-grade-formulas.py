"""Export grade-initialization formula dependencies from the installed client."""
import json,sys,zlib
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts'))
sys.path.insert(0,'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from client.formats import detect_payload
from client.intake import configure_unity,json_compatible
import UnityPy
configure_unity(json.loads((root/'scripts/client/profiles/cn-0306-format.json').read_text(encoding='utf-8')))
manifest=parse_manifest(Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/default_package'),
    resolve_terms=('elementformulaconfig',))
hits=list(manifest.iter_bundle_hits(('elementformulaconfig',)))
if len(hits)!=1 or str(manifest.package_version)!='2302423':raise ValueError('current formula bundle missing or ambiguous')
index,name=hits[0]
raw,info=manifest.bundle_bytes(index),manifest.bundle_info(index)
if zlib.crc32(raw)!=info['fileCRC']:raise ValueError('current formula bundle slice differs from manifest')
kind,data,_=detect_payload(raw)
if kind!='unity':raise ValueError('formula dependency is not a Unity bundle')
environment=UnityPy.load(data)
programs=[]
for obj in environment.objects:
    if obj.type.name!='MonoBehaviour':continue
    tree=json_compatible(obj.read_typetree())
    for row in tree.get('array',[]):
        if row['id'] in [1,5]:programs.append({**row,'build':'2160028'})
if sorted(p['id'] for p in programs)!=[1,5]:raise ValueError('initial grade formula dependencies missing')
out=root/'work/visual-continuation/grade-initial-formulas-2302423-20261017.json'
out.write_text(json.dumps({'dataBuild':'2302423','mechanicsBuild':'2160028','logicalName':name,'source':info,'programs':programs},
    ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'output':str(out),'build':manifest.package_version,'formulaIds':[p['id'] for p in programs]}))
