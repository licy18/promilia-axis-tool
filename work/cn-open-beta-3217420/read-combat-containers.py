"""Locate the installed public-beta combat slices using the existing Extractor."""

import argparse
import hashlib
import json
import sys
import zlib
from pathlib import Path


BUILD = '3217420'
BASE_BUILD = '2868078'
CONTAINERS = {
    'assets/resourcesassets/config/vstring/azurconfig/azurconfig.bytes': 'azurconfig.bin',
    'assets/resourcesassets/config/vstring/sobytes/sodata.bytes': 'sodata.bin',
}
HOTFIX_PREFIX = 'assets/resourcesassets/coderes/hybridclr/hotfixdlls/'


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--extractor', type=Path, default=Path('C:/Codex/AzPr Extractor'))
    args.add_argument('--client', type=Path, default=Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data'))
    args.add_argument('--out', type=Path, required=True)
    options = args.parse_args()
    client, out = options.client.resolve(), options.out.resolve()
    if out.is_relative_to(client.parent) or client.is_relative_to(out):
        raise ValueError('Separate the output from the installed client')
    out.mkdir(parents=True, exist_ok=False)

    extractor = options.extractor.resolve()
    sys.path[:0] = [str(extractor / 'scripts'), str(
        extractor / 'tools/AzPrCharacterViewer_Unified/LocalRestorationCompiler/compiler/backend')]
    from parse_yooasset_manifest import parse_manifest
    from decode_native_config import decode
    from export_mmap_tables import Strings

    text_source = extractor / 'outputs/cn-pc-3217420-text-tables'
    decoded = extractor / 'work/cn-pc-3217420-text-tables/native/decoded'
    receipt = json.loads((text_source / 'sources.json').read_text(encoding='utf-8'))
    vstrings = (decoded / 'vstring_vstring.bin').read_bytes()
    if receipt['packageVersion'] != BUILD or hashlib.sha256(vstrings).hexdigest() != receipt['vstring']['decodedSha256']:
        raise ValueError('Installed manifest paths require the matching decoded VString pool')
    strings = Strings(vstrings)

    def manifest_path(package):
        if package == 'static_package':
            return client / 'StreamingAssets/.res' / package / f'00_{package}_{BASE_BUILD}.bytes'
        return client / '.res' / package / 'ManifestFiles' / f'00_{package}_{BUILD}.bytes'

    report = {'source': str(client), 'dataBuild': BUILD, 'packages': [], 'records': [], 'decoded': [], 'issues': []}
    for package in ('raw_base_package', 'raw_streaming_package', 'raw_nostreaming_package', 'default_package', 'static_package'):
        path = manifest_path(package)
        manifest = parse_manifest(path, resolve_pack_ids=set())
        header = manifest['header']
        build = BASE_BUILD if package == 'static_package' else BUILD
        if header['package_name'] != package or header['package_version'] != build or manifest['validation_errors']:
            raise ValueError(f'Invalid installed manifest: {path}: {manifest["validation_errors"][:5]}')
        report['packages'].append({'name': package, 'build': build, 'manifest': str(path),
            'assets': len(manifest['assets']), 'bundles': len(manifest['bundles']), 'status': 'indexed'})
        if package != 'raw_base_package':
            continue

        if manifest['source']['sha256'] != receipt['vstring']['manifest']['sha256']:
            raise ValueError('Installed manifest differs from the VString source receipt')
        selected = []
        for asset in manifest['assets']:
            name = (strings.get(asset.asset_path_key) or '').lower()
            if name in CONTAINERS or name.startswith(HOTFIX_PREFIX) and name.endswith(('.dll.bytes', '.mv.bytes')):
                selected.append((name, manifest['bundles'][asset.bundle_id]))
        if len({name for name, _ in selected}) != len(selected) or not CONTAINERS.keys() <= {name for name, _ in selected}:
            raise ValueError('Combat slices are absent or ambiguous')
        resolved = parse_manifest(path, resolve_pack_ids={bundle.pack_res_id for _, bundle in selected})
        if resolved['source'] != manifest['source']:
            raise ValueError('The manifest changed during the read')
        for name, bundle in selected:
            pack = resolved['pack_res'][bundle.pack_res_id]
            physical = Path(pack.pack_res_name).resolve()
            if not physical.is_relative_to(client) or not 0 <= bundle.file_offset < bundle.file_offset + bundle.file_size <= pack.file_size:
                raise ValueError(f'Invalid installed asset slice: {name}')
            with physical.open('rb') as stream:
                stream.seek(bundle.file_offset)
                data = stream.read(bundle.file_size)
            if len(data) != bundle.file_size or zlib.crc32(data) != bundle.file_crc:
                raise ValueError(f'Asset size/CRC differs from installed manifest: {name}')
            report['records'].append({'index': bundle.bundle_index, 'package': package, 'build': build,
                'manifest': str(path), 'assetPath': name, 'logicalPath': 'rd_' + name.replace('/', '_').replace('.', '_'),
                'packageDir': str(physical.parent), 'file': physical.name, 'offset': bundle.file_offset,
                'size': len(data), 'sliceCrc32': bundle.file_crc, 'headerHex': data[:8].hex()})
            if name in CONTAINERS:
                # The Extractor keeps the original envelope. Axis uses payload-relative buffers.
                plain = decode(data)
                output = out / CONTAINERS[name]
                output.write_bytes(plain[4120:])
                report['decoded'].append({'assetPath': name, 'build': build, 'output': str(output),
                    'bytes': len(plain) - 4120, 'headerHex': plain[4120:4144].hex(), 'sliceVerified': True})

    report['vstring'] = {'path': str(decoded / 'vstring_vstring.bin'), 'headerBytes': 4120,
        'build': BUILD, 'receipt': str(text_source / 'sources.json')}
    write_json(out / 'report.json', report)
    print(json.dumps({'dataBuild': BUILD, 'packages': len(report['packages']), 'slices': len(report['records']),
        'decoded': report['decoded']}, ensure_ascii=False))


if __name__ == '__main__':
    main()
