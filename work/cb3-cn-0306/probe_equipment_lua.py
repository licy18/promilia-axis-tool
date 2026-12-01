"""Current equipment level, quality and instance attribute rules."""
import sys,json,zlib,subprocess
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parents[1]/'scripts'))
sys.path.insert(0,'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from client.formats import detect_payload
terms=('src_ui_configtpl_accessory','src_ui_manager_accessory')
m=parse_manifest(Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/raw_nostreaming_package'),resolve_terms=terms)
out=root/'equipment-lua-current';out.mkdir(exist_ok=True)
report=[]
for i,name in m.iter_bundle_hits(terms):
    raw=m.bundle_bytes(i);info=m.bundle_info(i)
    assert zlib.crc32(raw)==info['fileCRC']
    kind,data,_=detect_payload(raw);assert kind=='lua'
    source=out/(name+'.luac');source.write_bytes(data)
    result=subprocess.run(['C:/Codex/AzPr Extractor/tools/jre/bin/java.exe','-jar',
        'C:/Codex/AzPr Extractor/tools/unluac.jar',str(source)],capture_output=True,check=True)
    source.with_suffix('.lua').write_bytes(result.stdout)
    report.append({'logicalName':name,'build':m.package_version,'source':info})
(out/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print('current Lua files',len(report))
