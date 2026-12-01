"""Locate exact switch-field bytecode references without decompiling all Lua."""
import argparse,json,re,sys,zlib
from pathlib import Path
sys.dont_write_bytecode=True
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parents[1]/'scripts'))
sys.path.insert(0,'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from client.formats import detect_payload
terms=('lua_64_src_',)
parser=argparse.ArgumentParser()
parser.add_argument('--needle',action='append')
parser.add_argument('--outstem',default='switch-lua-references')
parser.add_argument('--package-root',type=Path,default=Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/raw_nostreaming_package'))
parser.add_argument('--decode-all',action='store_true',help='检索全部解码载荷，不只按原编码字节预筛')
args=parser.parse_args()
if not re.fullmatch(r'[a-z0-9-]+',args.outstem):raise ValueError('Invalid output stem')
m=parse_manifest(args.package_root,resolve_terms=terms)
needles=args.needle or ['formationSwitchCD','SetSwitchCDRemainTime','SetSwitchEnergyPoint']
encoded={name:[name.encode(),bytes(c^0x40 for c in name.encode())] for name in needles}
records=[];count=0;bytes_read=0;errors=[];formats={}
for index,name in m.iter_bundle_hits(terms):
    count+=1;raw=m.bundle_bytes(index);bytes_read+=len(raw)
    found=[key for key,values in encoded.items() if any(value in raw for value in values)]
    if not found and not args.decode_all:continue
    info=m.bundle_info(index)
    if zlib.crc32(raw)!=info['fileCRC']:raise ValueError('Current Lua reference slice changed')
    try:kind,payload,key=detect_payload(raw)
    except Exception as error:
        if not args.decode_all:raise
        errors.append({'logicalName':name,'error':str(error)});continue
    formats[kind]=formats.get(kind,0)+1
    references=[needle for needle in needles if needle.encode() in payload]
    if not found and not references:continue
    records.append({'logicalName':name,'build':str(m.package_version),'format':kind,'xorKey':key,
        'references':references,'source':info})
(root/(args.outstem+'.json')).write_text(json.dumps({'build':str(m.package_version),'packageRoot':str(args.package_root),
    'scannedBusinessLua':count,'bytesRead':bytes_read,'decodeAll':args.decode_all,'formats':formats,'decodeErrors':errors,
    'needles':needles,'records':records,'sourceExecuted':False,
    'scope':'exact decoded symbol constants; aliases, reflection, runtime values and server paths are not excluded'},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'build':str(m.package_version),'scannedBusinessLua':count,'bytesRead':bytes_read,'decodeErrors':len(errors),
    'matches':[{'name':r['logicalName'],'references':r['references']} for r in records]},ensure_ascii=False))
