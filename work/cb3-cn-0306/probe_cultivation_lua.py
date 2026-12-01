"""Re-extract current cultivation UI rules for source inspection."""
import sys,json,zlib,subprocess
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parents[1]/'scripts'))
sys.path.insert(0,'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from client.formats import detect_payload
from client.intake import resolve_decompiler
terms=tuple('src_ui_configtpl_'+n+'_lua' for n in ('soulessencetpl','heroranktpl','herogradetpl','accessorymaintpl','accessorysettpl','herotpl','templateherotpl','templatevaluetpl','unitpropertytpl'))+('src_ui_manager_hero_heromanager_lua','lua_64_src_const_lua','src_core_mathexr_lua')
terms+=('src_ui_manager_attribute_attributemanager_lua','src_ui_configtpl_battleinfotpl_lua')
manifest=parse_manifest(Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/raw_nostreaming_package'),resolve_terms=terms)
out=root/'cultivation-lua-current';out.mkdir(exist_ok=True)
report=[]
for i,name in manifest.iter_bundle_hits(terms):
    raw=manifest.bundle_bytes(i);info=manifest.bundle_info(i)
    assert zlib.crc32(raw)==info['fileCRC']
    kind,data,_=detect_payload(raw);assert kind=='lua'
    source=out/(name+'.luac');source.write_bytes(data)
    target=source.with_suffix('.lua')
    subprocess.run([str(resolve_decompiler(None,'C:/Codex/AzPr Extractor')),'-D','lua53','--comment','false','-i',str(source),'-o',str(target)],check=True,capture_output=True)
    report.append({'logicalName':name,'build':manifest.package_version,'source':info,'output':str(target)})
(out/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print('Current Lua sources:',len(report))
