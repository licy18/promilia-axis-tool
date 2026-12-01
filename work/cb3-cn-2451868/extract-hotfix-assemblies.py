"""Extract exact current HybridCLR assembly slices; never load or execute their code."""
import json,re,sys,zlib
from pathlib import Path
sys.dont_write_bytecode=True
root=Path(__file__).resolve().parent
repo=root.parents[1]
sys.path.insert(0,'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest

term='coderes_hybridclr_hotfixdlls_'
manifest=parse_manifest(Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/raw_base_package'),resolve_terms=(term,))
if str(manifest.package_version)!='2451868':raise ValueError('Installed assembly source changed')
hits=list(manifest.iter_bundle_hits((term,)))
if not hits or len(hits)>20:raise ValueError('Unexpected assembly inventory; inspect before extraction')
out=root/'hotfix-assemblies';out.mkdir(exist_ok=True)
records=[]
for index,name in hits:
    match=re.fullmatch(r'rd_assets_resourcesassets_coderes_hybridclr_hotfixdlls_([a-z0-9-]+)_(dll|mv)_bytes',name)
    if not match:raise ValueError('Unexpected assembly logical name: '+name)
    info=manifest.bundle_info(index);data=manifest.bundle_bytes(index)
    if len(data)!=info['fileSize'] or zlib.crc32(data)!=info['fileCRC']:raise ValueError('Assembly source slice mismatch')
    path=out/(match[1]+'.'+match[2]+'.bytes')
    if path.exists() and path.read_bytes()!=data:raise ValueError('Keep previous extraction when source changes: '+str(path))
    if not path.exists():path.write_bytes(data)
    records.append({'logicalName':name,'dataBuild':str(manifest.package_version),'source':info,'output':str(path),
                    'bytes':len(data),'prefixHex':data[:32].hex(),'peHeaderAtZero':data[:2]==b'MZ'})
report={'sourceClient':'C:/AP/AzurPromilia/AzurPromilia_Game','package':'raw_base_package','dataBuild':str(manifest.package_version),
        'status':'slices-extracted','codeExecuted':False,'runtimeBound':False,'records':records}
(out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'output':str(out),'records':[{'name':Path(r['output']).name,'bytes':r['bytes'],
  'prefixHex':r['prefixHex'],'peHeaderAtZero':r['peHeaderAtZero']} for r in records]},ensure_ascii=False))
