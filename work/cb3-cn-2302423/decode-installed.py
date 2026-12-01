"""Read installed 2302423 slices; preserve codec provenance and old outputs."""
import filecmp
import io
import json
import re
import sys
import zlib
from pathlib import Path

root = Path(__file__).resolve().parent
repo = root.parents[1]
baseline = repo / 'work/cb3-cn-0306'
previous = repo / 'work/cb3-cn-2243147/decoded'
sys.path.insert(0, str(repo / 'scripts'))
sys.path.insert(0, 'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from client.mmap_codec import decode_stream

dump = (baseline / 'code/dump/dump.cs').read_text(encoding='utf-8')
metadata = (baseline / 'global-metadata.decoded.dat').read_bytes()
def constant(name, size):
    match = re.search(re.escape(name) + r' /\*Metadata offset (0x[0-9A-Fa-f]+)\*/', dump)
    if not match:
        raise ValueError('recorded codec constant missing')
    offset = int(match[1], 16)
    value = metadata[offset:offset+size]
    if len(value) != size:
        raise ValueError('codec constant truncated')
    return value

key = constant('C8B871500DA1BA1E0DA55C41F88A216145F0EFB067327C72222A04D84E3BC50B', 32)
iv = constant('4B836389DDF3EC29A55A7F5CA38042DE7D26AB6F3B26645EB85B4D2D8BB0533A', 16)
before = {r['logicalName']: r for r in json.loads((previous / 'report.json').read_text(encoding='utf-8'))['records']}
destination = root / 'decoded'
destination.mkdir(exist_ok=False)
report = {'codecConstantBaseline': '2160028', 'comparisonBaseline': '2243147',
          'runtimeReady': False, 'records': []}
client = Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data')
for package, term in [('raw_base_package', '_config_vstring_'), ('raw_streaming_package', 'newtablemmap')]:
    manifest = parse_manifest(client / 'StreamingAssets/.res' / package, resolve_terms=(term,))
    if str(manifest.package_version) != '2302423':
        raise ValueError(f'unexpected installed build: {manifest.package_version}')
    for index, name in manifest.iter_bundle_hits((term,)):
        target = destination / (name + '.decoded.bin')
        info = manifest.bundle_info(index)
        payload = manifest.bundle_bytes(index)
        if len(payload) != info['fileSize'] or zlib.crc32(payload) != info['fileCRC']:
            raise ValueError('installed slice size/CRC mismatch')
        with target.open('xb') as stream:
            decoded = decode_stream(io.BytesIO(payload), stream, key, iv)
        row = {'manifest': str(manifest.manifest_path), 'build': str(manifest.package_version),
               'logicalName': name, 'source': info, 'output': str(target), **decoded,
               'sameDecodedBytesAs2243147': filecmp.cmp(target, before[name]['output'], shallow=False) if name in before else None}
        report['records'].append(row)
        (destination / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
        print(name, row['build'], decoded['decodedBytes'], row['sameDecodedBytesAs2243147'], flush=True)
if len(report['records']) != 4:
    raise ValueError('expected exactly four installed MMap containers')
