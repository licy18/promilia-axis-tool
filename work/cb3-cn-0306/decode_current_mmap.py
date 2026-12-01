"""Decode four current hot-update resources using same-client recovered constants."""
import json
import re
import sys
import time
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parents[1]/'scripts'))
sys.path.insert(0, 'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from client.mmap_codec import decode_stream

dump = (ROOT/'code/dump/dump.cs').read_text(encoding='utf8')
metadata = (ROOT/'global-metadata.decoded.dat').read_bytes()

def field_bytes(name, size):
    match = re.search(re.escape(name)+r' /\*Metadata offset (0x[0-9A-Fa-f]+)\*/',dump)
    if not match:
        raise ValueError('current dump field missing')
    offset = int(match[1],16)
    value = metadata[offset:offset+size]
    if len(value) != size:
        raise ValueError('metadata field out of bounds')
    return value, offset

key, key_offset = field_bytes('C8B871500DA1BA1E0DA55C41F88A216145F0EFB067327C72222A04D84E3BC50B',32)
iv, iv_offset = field_bytes('4B836389DDF3EC29A55A7F5CA38042DE7D26AB6F3B26645EB85B4D2D8BB0533A',16)
out = ROOT/'decoded-2160028-v2'
out.mkdir(exist_ok=True)
report = {'sourceRoot':'C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data',
          'keyMetadataOffset':key_offset,'ivMetadataOffset':iv_offset,
          'structuredTablesReady':False,'runtimeReady':False,'records':[]}
started = time.monotonic()
for package, term in [('raw_base_package','_config_vstring_'),('raw_streaming_package','newtablemmap')]:
    manifest = parse_manifest(Path(report['sourceRoot'])/'StreamingAssets/.res'/package,resolve_terms=(term,))
    for i,name in enumerate(manifest.bundle_names):
        if term not in name:
            continue
        target = out/(name+'.decoded.bin')
        if target.exists():
            raise ValueError('output exists; use a new destination')
        info = manifest.bundle_info(i)
        data = manifest.bundle_bytes(i)
        if len(data)!=info['fileSize'] or zlib.crc32(data)!=info['fileCRC']:
            raise ValueError('current source slice mismatch')
        import io
        with target.open('wb') as f:
            result=decode_stream(io.BytesIO(data),f,key,iv)
        report['records'].append({'manifest':str(manifest.manifest_path),'build':manifest.package_version,
                                  'logicalName':name,'source':info,'output':str(target),**result})
        (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
        print(name,manifest.package_version,result['decodedBytes'],flush=True)
report['seconds']=round(time.monotonic()-started,3)
(out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
