"""受边界检查的格式适配器，不包含角色 ID、公式或旧客户端摘要白名单。

Compact 2.3.1 布局来自本机 Extractor scripts/azpr_compact_manifest.py；
LRGB1001 布局来自 scripts/export_assets.py。这里独立维护，运行不依赖其目录。
"""
from __future__ import annotations

import json
import math
import struct
from pathlib import Path


class FormatError(ValueError):
    pass


class Reader:
    def __init__(self, data: bytes):
        self.data, self.pos = data, 0

    def take(self, count: int) -> bytes:
        if count < 0 or self.pos + count > len(self.data):
            raise FormatError(f"truncated data at {self.pos}, requested {count}")
        result = self.data[self.pos:self.pos + count]
        self.pos += count
        return result

    def unpack(self, fmt: str):
        return struct.unpack(fmt, self.take(struct.calcsize(fmt)))

    def string(self) -> str:
        return self.take(self.unpack('<H')[0]).decode('utf-8')

    def count(self, minimum_size: int = 1) -> int:
        value = self.unpack('<i')[0]
        if value < 0 or value > (len(self.data) - self.pos) // minimum_size:
            raise FormatError(f"invalid count {value} at {self.pos - 4}")
        return value

    def end(self):
        if self.pos != len(self.data):
            raise FormatError(f"unconsumed bytes: {len(self.data) - self.pos}")


def safe_child(root: Path, relative: str) -> Path:
    # 同时处理 Windows drive、反斜线、POSIX 路径；manifest 字段不是可执行路径。
    normalized = relative.replace('\\', '/')
    if not normalized or ':' in normalized or normalized.startswith('/'):
        raise FormatError(f"unsafe resource path: {relative}")
    parts = normalized.split('/')
    if any(part in ('', '.', '..') or part.endswith((' ', '.')) for part in parts):
        raise FormatError(f"unsafe resource path: {relative}")
    base = normalize_windows_prefix(root.resolve())
    target = normalize_windows_prefix(base.joinpath(*parts).resolve())
    if not target.is_relative_to(base):
        raise FormatError(f"resource path escapes root: {relative}; root={base}; target={target}")
    return target


def normalize_windows_prefix(path: Path) -> Path:
    # Windows 在并发创建目录期间，realpath 有时返回带 \\?\ 的路径。
    # 将等价的 DOS/UNC 表达统一后再做包含关系检查，不放宽目录边界。
    value = str(path)
    if value.startswith('\\\\?\\UNC\\'):
        value = '\\\\' + value[8:]
    elif value.startswith('\\\\?\\'):
        value = value[4:]
    return Path(value)


def parse_manifest(data: bytes, *, catalog: dict | None = None, binary_names=False, allow_unresolved_binary_names=False) -> dict:
    reader = Reader(data)
    if reader.unpack('<I')[0] != 0x594F4F:
        raise FormatError('unsupported manifest magic')
    version = reader.string()
    if version != '2.3.1':
        raise FormatError(f'unsupported manifest version: {version}')
    reader.take(3)
    output_style, bundle_type = reader.unpack('<ii')
    pipeline, package, build, note = (reader.string() for _ in range(4))
    assets = [reader.unpack('<iiiiII') for _ in range(reader.count(24))]
    asset_dependencies = [reader.unpack('<i')[0] for _ in range(reader.count(4))]
    bundles = [reader.unpack('<qIiiiiiIqIiBBBB') for _ in range(reader.count(56))]
    references = [reader.unpack('<i')[0] for _ in range(reader.count(4))]
    file_names = ([reader.take(16).hex() for _ in range(reader.count(16))] if binary_names
                  else [reader.string() for _ in range(reader.count(2))])
    packs = []
    for _ in range(reader.count(16)):
        if binary_names:
            name, hash_name = reader.take(16).hex(), reader.take(16).hex()
            size, file_id, crc = reader.unpack('<qII')
        else:
            name, hash_name = reader.string(), reader.string()
            size, crc = reader.unpack('<qI')
        if size < 0:
            raise FormatError('negative physical pack size')
        packs.append({'file': name, 'hashName': hash_name, 'size': size, 'crc': crc})
        if binary_names:
            packs[-1].update(binaryName=name, fileId=file_id)
    names = [reader.string() for _ in range(reader.count(2))]
    reader.end()
    if len(names) != len(bundles):
        raise FormatError('logical bundle/name count mismatch')
    if binary_names and not (allow_unresolved_binary_names and catalog is None):
        if not catalog or catalog.get('PackageName') != package or str(catalog.get('PackageVersion')) != build:
            raise FormatError('binary-name manifest requires same-package/build catalog')
        wrappers = catalog.get('Wrappers', [])
        if len(wrappers) != len(packs) or len({w['FileName'] for w in wrappers}) != len(packs):
            raise FormatError('binary-name catalog count or duplicate mismatch')
        for pack, wrapper in zip(packs, wrappers):
            pack['file'] = wrapper['FileName']
            pack['catalogGuid'] = wrapper['BundleGUID']
    dependency_by_bundle = {}
    for bundle_id, _, start, count, _, _ in assets:
        if not (0 <= bundle_id < len(bundles)) or start < 0 or count < 0 or start + count > len(asset_dependencies):
            raise FormatError('invalid asset dependency range')
        dependencies = asset_dependencies[start:start + count]
        if any(not 0 <= item < len(bundles) for item in dependencies):
            raise FormatError('invalid asset dependency bundle id')
        dependency_by_bundle.setdefault(bundle_id, set()).update(dependencies)
    records = []
    for index, bundle in enumerate(bundles):
        size, crc, file_index, dependencies, ref_start, ref_count, main_count, pack_id, offset, tags, bundle_index, encrypted, asset_refs, _, _ = bundle
        if not (0 <= pack_id < len(packs) and 0 <= file_index < len(file_names)):
            raise FormatError(f'invalid pack/file index in bundle {index}')
        if size < 0 or offset < 0 or offset + size > packs[pack_id]['size']:
            raise FormatError(f'invalid logical slice in bundle {index}')
        if ref_start < 0 or ref_count < 0 or ref_start + ref_count > len(references):
            raise FormatError(f'invalid reference range in bundle {index}')
        records.append({'index': index, 'logicalPath': names[index],
                        'file': packs[pack_id]['file'], 'fileName': file_names[file_index],
                        'offset': offset, 'size': size, 'encrypted': bool(encrypted),
                        'dependencyIds': sorted(dependency_by_bundle.get(index, ())),
                        'referenceIds': references[ref_start:ref_start + ref_count]})
        if binary_names:
            records[-1]['sliceCrc32'] = crc
            records[-1]['physicalNameSource'] = 'unresolved-binary-name' if catalog is None else 'same-build-catalog-order'
    return {'format': f'azpr-compact-{version}' + ('-binary-names' if binary_names else ''), 'package': package, 'build': build,
            'pipeline': pipeline, 'note': note, 'outputStyle': output_style,
            'bundleType': bundle_type, 'assetCount': len(assets), 'packs': packs, 'records': records}


def read_manifest(path: Path, *, allow_unresolved_binary_names=False) -> dict:
    """Try complete bounded layouts; a shared version string is not a layout guarantee."""
    data = path.read_bytes()
    try:
        return parse_manifest(data)
    except (ValueError, UnicodeError):
        catalog_path = path.parent / 'BuildinCatalog.json'
        if not catalog_path.is_file():
            if allow_unresolved_binary_names:
                return parse_manifest(data, binary_names=True, allow_unresolved_binary_names=True)
            raise
        catalog = json.loads(catalog_path.read_text(encoding='utf-8-sig'))
        return parse_manifest(data, catalog=catalog, binary_names=True)


def compact_string(reader: Reader) -> str:
    tag = reader.unpack('B')[0]
    if tag in (0, 6):
        return ''
    sizes = {0x16: '>B', 0x26: '>H', 0x36: '>I'}
    if tag not in sizes:
        raise FormatError(f'unsupported string tag {tag:#x}')
    return reader.take(reader.unpack(sizes[tag])[0]).decode('utf-8')


def compact_number(reader: Reader, field_type: str):
    tag = reader.unpack('B')[0]
    if field_type == 'float':
        if tag == 0:
            return 0.0
        if tag != 5:
            raise FormatError(f'unsupported float tag {tag:#x}')
        number = reader.unpack('>f')[0]
        if not math.isfinite(number):
            raise FormatError('non-finite float')
        return number
    if tag in (1, 2, 3, 4):
        return int.from_bytes(reader.take(tag), 'big', signed=True)
    if tag in (0x09, 0x0A, 0x0B, 0x0C) and field_type in ('long', 'int64'):
        return int.from_bytes(reader.take(tag - 4), 'big', signed=True)
    return tag - 256 if tag >= 128 else tag


def parse_lrgb(data: bytes) -> dict:
    reader = Reader(data)
    if reader.take(8) != b'LRGB1001':
        raise FormatError('unsupported LRGB version')
    count, _, hash_len, comments_len, types_len, names_len, data_len = reader.unpack('>7I')
    reader.take(hash_len)  # 内嵌摘要是文件布局的一部分，不作为准入条件。
    columns = []
    for length in (comments_len, types_len, names_len):
        section = Reader(reader.take(length))
        values = []
        while section.pos < len(section.data):
            values.append(compact_string(section))
        if len(values) != count:
            raise FormatError('LRGB field header count mismatch')
        columns.append(values)
    comments, types, names = columns
    if len(set(names)) != len(names):
        raise FormatError('duplicate LRGB field names')
    fields = [dict(name=name, type=kind, comment=comment)
              for name, kind, comment in zip(names, types, comments)]
    body = Reader(reader.take(data_len))
    reader.end()
    rows = []
    while body.pos < len(body.data):
        length = body.unpack('>H')[0]
        row_reader = Reader(body.take(length - 2))
        row = {}
        for field in fields:
            kind = field['type']
            if kind in ('string', 'langstring'):
                value = compact_string(row_reader)
            elif kind in ('int', 'long', 'int64', 'float', 'bool'):
                value = compact_number(row_reader, kind)
                if kind == 'bool':
                    value = bool(value)
            else:
                raise FormatError(f'unsupported LRGB field type: {kind}')
            # 保留 int64 精度；JSON 的 JS 消费端不能安全表示的整数使用十进制字符串。
            if isinstance(value, int) and not isinstance(value, bool) and abs(value) > 2**53 - 1:
                value = str(value)
            row[field['name']] = value
        row_reader.end()
        rows.append(row)
    return {'fields': fields, 'rowCount': len(rows), 'rows': rows}


def detect_payload(data: bytes) -> tuple[str, bytes, int | None]:
    # 依据 magic 推导单字节 XOR，再验证完整 magic，不凭客户端版本选择 0x40。
    signatures = ((b'LRGB1001', 'lrgb'), (b'UnityFS', 'unity'), (b'\x1bLua', 'lua'))
    for signature, kind in signatures:
        if len(data) < len(signature):
            continue
        key = data[0] ^ signature[0]
        if bytes(byte ^ key for byte in data[:len(signature)]) == signature:
            decoded = data.translate(bytes(i ^ key for i in range(256))) if key else data
            return kind, decoded, key
    # Lua chunk 可以带前缀。0x40 只是优先探测项；全部 256 个单字节编码都按 magic 验证。
    keys = [0, 0x40, *[key for key in range(256) if key not in (0, 0x40)]]
    for key in keys:
        magic = bytes(byte ^ key for byte in b'\x1bLua')
        offset = data[:4096].find(magic)
        if offset >= 0:
            decoded = data.translate(bytes(i ^ key for i in range(256))) if key else data
            return 'lua', decoded[offset:], key
    text_keys = {0}
    if data:
        text_keys.update(data[0] ^ first for first in b'{[ \r\n\t')
    for key in sorted(text_keys):
        try:
            decoded = data.translate(bytes(i ^ key for i in range(256))) if key else data
            text = decoded.decode('utf-8-sig')
            if text.lstrip().startswith(('{', '[')):
                json.loads(text)
                return 'json', text.encode('utf-8'), key
            if text.lstrip().startswith(('--', 'return ', 'local ', 'function ')):
                return 'lua-text', text.encode('utf-8'), key
        except (UnicodeError, ValueError):
            pass
    return 'unknown', data, None


def protobuf_wire(data: bytes, depth=0):
    """无外部依赖的 wire 目录；不猜字段业务含义，原始长度字段同时保留 base64。"""
    import base64
    reader = Reader(data)
    def varint():
        number = 0
        for shift in range(0, 70, 7):
            byte = reader.take(1)[0]
            number |= (byte & 0x7F) << shift
            if byte < 0x80:
                return number
        raise FormatError('protobuf varint overflow')
    fields = []
    while reader.pos < len(data):
        tag = varint()
        number, wire = tag >> 3, tag & 7
        if not 1 <= number < 2**29:
            raise FormatError('invalid protobuf field number')
        field = {'field': number, 'wire': wire}
        if wire == 0:
            value = varint()
            field['value'] = str(value) if value > 2**53 - 1 else value
        elif wire in (1, 5):
            field['hex'] = reader.take(8 if wire == 1 else 4).hex()
        elif wire == 2:
            value = reader.take(varint())
            field['base64'] = base64.b64encode(value).decode('ascii')
            try:
                text = value.decode('utf-8')
                if all(char.isprintable() or char in '\r\n\t' for char in text):
                    field['text'] = text
            except UnicodeError:
                pass
            if depth < 12 and value:
                try:
                    field['nestedWireCandidate'] = protobuf_wire(value, depth + 1)
                except (ValueError, IndexError):
                    pass
        else:
            raise FormatError(f'unsupported protobuf wire type {wire}')
        fields.append(field)
    return fields


def detect_protobuf_descriptor(data: bytes):
    # descriptor 文件含源 .proto 名。解码成功后仍只输出 wire 结构和原文。
    for key in (0, 0x40, *[key for key in range(256) if key not in (0, 0x40)]):
        suffix = bytes(byte ^ key for byte in b'.proto')
        if suffix not in data[:4096]:
            continue
        decoded = data.translate(bytes(i ^ key for i in range(256))) if key else data
        try:
            fields = protobuf_wire(decoded)
            if fields and all(field['field'] == 1 and field['wire'] == 2 for field in fields):
                return decoded, fields, key
        except (ValueError, IndexError):
            pass
    return None
