"""Export only the current battle/formation Lua required for switch analysis."""
import argparse,json,sys
from pathlib import Path
sys.dont_write_bytecode=True
root=Path(__file__).resolve().parent
repo=root.parents[1]
sys.path.insert(0,str(repo/'scripts'))
sys.path.insert(0,'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from client.intake import decode_record,resolve_decompiler,resolve_java_fallback

parser=argparse.ArgumentParser()
parser.add_argument('--out',default='switch-business')
parser.add_argument('--term',action='append')
args=parser.parse_args()
terms=tuple(args.term or ['lua_64_src_modules_battle_battlemanager_lua_bytes','lua_64_src_ui_manager_formation_'])
manifest=parse_manifest(Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/raw_nostreaming_package'),resolve_terms=terms)
if str(manifest.package_version)!='2451868':raise ValueError('Installed source changed during Lua intake')
hits=list(manifest.iter_bundle_hits(terms))
if not 1<=len(hits)<=10:raise ValueError('Unexpected current switch Lua query size')
output=(root/args.out).resolve()
if not output.is_relative_to(root):raise ValueError('Lua output must stay inside this snapshot')
output.mkdir(exist_ok=False)
decompiler=resolve_decompiler(None,'C:/Codex/AzPr Extractor')
fallback=resolve_java_fallback('C:/Codex/AzPr Extractor')
records=[]
for index,name in hits:
    info=manifest.bundle_info(index);pack=Path(info['packPath'])
    record={'packageDir':str(pack.parent),'file':pack.name,'logicalPath':name,'offset':info['fileOffset'],
        'size':info['fileSize'],'sliceCrc32':info['fileCRC']}
    result=decode_record(record,output,decompiler,10,lua_mode='all',java_fallback=fallback)
    records.append({'manifest':str(manifest.manifest_path),'build':str(manifest.package_version),'logicalName':name,'source':info,**result})
    (output/'report.json').write_text(json.dumps({'runtimeReady':False,'records':records},ensure_ascii=False,indent=2),encoding='utf-8')
    print(name,result['status'],result.get('decompilation'),flush=True)
if any(r['status']!='exported' for r in records):raise ValueError('Lua output is partial; inspect preserved bytecode and diagnostics')
