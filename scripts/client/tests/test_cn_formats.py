"""CN format changes with synthetic, source-independent boundary fixtures."""
import json
import struct
import sys
import tempfile
import unittest
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from client.formats import FormatError, Reader, compact_number, parse_manifest, read_manifest
from client.intake import decode_record


def string(value):
    raw = value.encode()
    return struct.pack('<H', len(raw)) + raw


def manifest(payload):
    i = lambda n: struct.pack('<i', n)
    head = i(0x594F4F) + string('2.3.1') + bytes(3) + i(0) * 2
    head += b''.join(map(string, ['RawFileBuildPipeline', 'raw', 'new-build', '']))
    bundle = struct.pack('<qIiiiiiIqIiBBBB', len(payload), zlib.crc32(payload), 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)
    return (head + i(0) * 2 + i(1) + bundle + i(0) + i(1) + bytes(range(16))
            + i(1) + bytes(range(32)) + struct.pack('<qII', len(payload), 0, zlib.crc32(payload))
            + i(1) + string('rn_assets_resourcesassets_config_newtable_test_bytes'))


class CNFormatsTest(unittest.TestCase):
    def test_binary_layout_and_wrong_catalog(self):
        payload = b'{"rows":[]}'
        catalog = {'PackageName': 'raw', 'PackageVersion': 'new-build',
                   'Wrappers': [{'FileName': 'p.r', 'BundleGUID': 'p'}]}
        raw = manifest(payload)
        parsed = parse_manifest(raw, catalog=catalog, binary_names=True)
        self.assertEqual(parsed['records'][0]['file'], 'p.r')
        self.assertEqual(parsed['records'][0]['sliceCrc32'], zlib.crc32(payload))
        for bad in [None, {**catalog, 'PackageVersion': 'old'}, {**catalog, 'Wrappers': []}]:
            with self.assertRaises(FormatError):
                parse_manifest(raw, catalog=bad, binary_names=True)
        with self.assertRaises(FormatError):
            parse_manifest(raw + b'junk', catalog=catalog, binary_names=True)
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'm.bytes').write_bytes(raw)
            (root / 'BuildinCatalog.json').write_text(json.dumps(catalog), encoding='utf8')
            self.assertEqual(read_manifest(root / 'm.bytes')['build'], 'new-build')
            (root / 'p.r').write_bytes(b'x' * len(payload))
            with self.assertRaisesRegex(FormatError, 'CRC mismatch'):
                decode_record({**parsed['records'][0], 'packageDir': str(root)}, root / 'out', None, 1)

    def test_variable_width_long_preserves_signed_values(self):
        for width in range(5, 9):
            for value in [-(2 ** (width * 8 - 2)), 2 ** (width * 8 - 2), 0]:
                reader = Reader(bytes([width + 4]) + value.to_bytes(width, 'big', signed=True))
                self.assertEqual(compact_number(reader, 'int64'), value)
                reader.end()
            with self.assertRaises(FormatError):
                compact_number(Reader(bytes([width + 4, 1])), 'int64')


if __name__ == '__main__':
    unittest.main()
