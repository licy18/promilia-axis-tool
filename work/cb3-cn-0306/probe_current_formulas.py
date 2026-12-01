"""Refresh the one current formula bundle, with the CN intake parser profile."""
import sys
import json
import zlib
from pathlib import Path

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parents[1] / 'scripts'))
sys.path.insert(0, 'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from client.formats import detect_payload
from client.intake import configure_unity, json_compatible
import UnityPy

profile = root.parents[1] / 'scripts/client/profiles/cn-0306-format.json'
configure_unity(json.loads(profile.read_text(encoding='utf-8')))
manifest = parse_manifest(Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/default_package'),
                          resolve_terms=('elementformulaconfig',))
hits = list(manifest.iter_bundle_hits(('elementformulaconfig',)))
if len(hits) != 1:
    raise ValueError('current formula bundle missing or ambiguous')
index, name = hits[0]
raw, info = manifest.bundle_bytes(index), manifest.bundle_info(index)
if zlib.crc32(raw) != info['fileCRC']:
    raise ValueError('bundle slice differs from current manifest')
kind, data, _ = detect_payload(raw)
if kind != 'unity':
    raise ValueError('unexpected formula payload')
environment = UnityPy.load(data)
objects = [{'pathId': str(o.path_id), 'data': json_compatible(o.read_typetree())}
           for o in environment.objects if o.type.name == 'MonoBehaviour']
output = root / 'current-formula-native'
output.mkdir(exist_ok=True)
(output / 'objects.json').write_text(json.dumps(objects, ensure_ascii=False, indent=2), encoding='utf-8')
(output / 'report.json').write_text(json.dumps({'build': manifest.package_version,
    'logicalName': name, 'source': info}, indent=2), encoding='utf-8')
print({'build': manifest.package_version, 'objects': len(objects)})
