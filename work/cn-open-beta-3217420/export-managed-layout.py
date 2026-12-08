"""Recover current MMap getter offsets from the validated managed image."""

import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path


REPO = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(REPO / 'scripts'), str(REPO / 'work/tools/managed-il')]
import dnfile
from dncil.cil.body.reader import read_method_body_from_bytes
from dnfile.utils import read_compressed_int
from client.semantic import read_json, write_json


PRIMITIVES = {0x02: 'bool', 0x03: 'char', 0x04: 'sbyte', 0x05: 'byte', 0x06: 'short', 0x07: 'ushort',
    0x08: 'int', 0x09: 'uint', 0x0a: 'long', 0x0b: 'ulong', 0x0c: 'float', 0x0d: 'double', 0x0e: 'string'}
READERS = {'ReadBoolean': 'bool', 'ReadInt32': 'int', 'ReadUInt32': 'uint', 'ReadInt64': 'long',
    'ReadSingle': 'float', 'ReadVString': 'VString', 'ReadUObjectId': 'UObjectId',
    'ReadPointer': 'pointer', 'ReadArray': 'array'}


def integer_constant(instruction):
    opcode = instruction.mnemonic
    if opcode in ('ldc.i4', 'ldc.i4.s'):
        return instruction.operand
    if opcode.startswith('ldc.i4.') and opcode[-1].isdigit():
        return int(opcode[-1])
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--managed-report', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    report = read_json(args.managed_report)
    [assembly] = [row for row in report['records'] if row['kind'] == 'dll' and row['assembly'] == 'assembly-csharp']
    if report['status'] != 'restored-for-static-inspection' or report['dataBuild'] != '3217420':
        raise ValueError('Current validated managed image required')
    image = Path(assembly['inspectionOutput'])
    metadata = read_json(args.managed_report.parent / 'assembly-csharp.metadata-report.json')
    pe = dnfile.dnPE(str(image), clr_lazy_load=True)
    md = pe.net.mdtables
    definitions = md.TypeDef.rows
    if len(definitions) != len(metadata['types']) or md.MethodDef.num_rows != len(metadata['methods']):
        raise ValueError('Managed image and type/method index differ')

    def type_name(coded):
        tag, rid = coded & 3, coded >> 2
        if not rid or tag not in (0, 1):
            raise ValueError('Unsupported type signature reference')
        if tag == 0:
            row = metadata['types'][rid - 1]
            return row['name'], definitions[rid - 1].struct.Extends_CodedIndex
        row = md.TypeRef.rows[rid - 1]
        return str(pe.net.strings.get(row.struct.TypeName_StringIndex)), 0

    def signature_type(signature, start):
        kind = signature[start]
        start += 1
        if kind in PRIMITIVES:
            return PRIMITIVES[kind], start, 0
        if kind in (0x11, 0x12):
            coded, size = read_compressed_int(signature[start:])
            name, base = type_name(coded)
            return name, start + size, base
        if kind == 0x15:
            name, start, _ = signature_type(signature, start)
            count, size = read_compressed_int(signature[start:])
            start += size
            arguments = []
            for _ in range(count):
                argument, start, _ = signature_type(signature, start)
                arguments.append(argument)
            return name.split('`')[0] + '<' + ','.join(arguments) + '>', start, 0
        raise ValueError('Unsupported returned metadata type')

    def method_range(index):
        start = definitions[index].struct.MethodList_Index
        end = definitions[index + 1].struct.MethodList_Index if index + 1 < len(definitions) else md.MethodDef.num_rows + 1
        return range(start, end)

    def fields_for(index):
        start = definitions[index].struct.FieldList_Index
        end = definitions[index + 1].struct.FieldList_Index
        fields = {}
        for rid in range(start, end):
            field = md.Field.rows[rid - 1].struct
            signature = pe.net.blobs.get(field.Signature_BlobIndex).value
            fields[str(pe.net.strings.get(field.Name_StringIndex))] = (rid, field.Flags, signature)
        return fields

    def read_int32_enum(index):
        fields = fields_for(index)
        if type_name(definitions[index].struct.Extends_CodedIndex)[0] != 'Enum' or fields['value__'][2] != b'\x06\x08':
            raise ValueError('Runtime enum must have Int32 storage')
        literals = {rid << 2: name for name, (rid, flags, _) in fields.items() if flags & 0x40}
        values = {}
        for row in md.Constant.rows:
            constant = row.struct
            name = literals.get(constant.Parent_CodedIndex)
            if name is None:
                continue
            data = pe.net.blobs.get(constant.Value_BlobIndex).value
            if constant.Type != 8 or len(data) != 4 or name in values:
                raise ValueError('Unexpected runtime enum literal')
            values[name] = int.from_bytes(data, 'little', signed=True)
        if values.keys() != set(literals.values()):
            raise ValueError('Runtime enum metadata has missing literals')
        return values

    [stack_enum] = [index for index, row in enumerate(metadata['types']) if row['name'] == 'EStackElementType']
    runtime_enums = {'EStackElementType': read_int32_enum(stack_enum)}

    selected = {row['name']: index for index, row in enumerate(metadata['types']) if row['namespace'] == 'Azur.Core.MMap'}
    helpers = {index: metadata['methods'][index - 1]['name'] for index in method_range(selected['AzurConfigReadHelper'])}
    layouts, sizes, enums = {}, {}, set()
    readers, skipped = defaultdict(set), Counter()
    abi = {}
    for name, namespace, expected, width in (
        ('MyFloat', 'Lens.Gameplay.Modules.BigWorld', [('_serializedValue', 'long')], 8),
        ('MyVector3', 'Lens.Gameplay.Modules.BigWorld', [(axis, 'MyFloat') for axis in 'xyz'], 24),
        ('MyCurveKeyframe', 'Lens.Gameplay.Modules.BigWorld', [(key, 'MyFloat') for key in ('time', 'value', 'inSlope', 'outSlope')], 32),
        ('ConfigKeyframe', 'Azur.Core.MMap', [(key, 'int' if key in ('tangentMode', 'weightedMode') else 'float')
            for key in ('time', 'value', 'inTangent', 'outTangent', 'tangentMode', 'weightedMode', 'inWeight', 'outWeight')], 32),
    ):
        [index] = [i for i, row in enumerate(metadata['types']) if row['name'] == name and row['namespace'] == namespace]
        fields = fields_for(index)
        instance = [(key, signature_type(sig, 1)[0]) for key, (_, flags, sig) in fields.items() if not flags & 0x10]
        if definitions[index].struct.Flags & 0x18 != 0x08 or instance != expected:
            raise ValueError(f'Unexpected current array element layout: {name}')
        abi[name + 'Size'] = width
        if name == 'MyFloat':
            fractional_places = fields['FRACTIONAL_PLACES'][0] << 2
            [constant] = [row.struct for row in md.Constant.rows if row.struct.Parent_CodedIndex == fractional_places]
            if constant.Type != 8 or pe.net.blobs.get(constant.Value_BlobIndex).value != b'\x10\x00\x00\x00':
                raise ValueError('Current MyFloat fractional width is not 16')
            abi['MyFloatFractionalBits'] = 16
    with (Path(report['source']) / 'globalgamemanagers').open('rb') as stream:
        unity_version_bytes = stream.read(4096)
    if b'2022.3.62f3\0' not in unity_version_bytes:
        raise ValueError('Unity Vector3Int layout needs a matching player version')
    # UnityCsReference 2022.3 uses three sequential Int32 fields.
    abi['Vector3IntSize'] = 12
    enum_array_types = set()
    for index, row in enumerate(metadata['types']):
        if row['namespace'] != 'Lens.Gameplay.Modules.BigWorld' or row['name'] not in ('ELockConditionType', 'ESkillSlotType'):
            continue
        base = definitions[index].struct.Extends_CodedIndex
        if base and type_name(base)[0] == 'Enum' and fields_for(index)['value__'][2] == b'\x06\x08':
            enum_array_types.add(row['name'])
    enums.update(enum_array_types)
    readers['Int32EnumArrayTypes'].update(enum_array_types)
    range_index = selected['ConfigFloatValueInfo']
    [range_setter] = [rid for rid in method_range(range_index)
        if metadata['methods'][rid - 1]['name'] == 'set_pointerOffset']
    inline_range_getter = ('ldarg.0', 'ldfld', 'ldc.i4.0', 'ble.s', 'ldloca.s', 'initobj', 'ldloca.s',
        'ldarg.0', 'ldfld', 'ldc.i4.s', 'add', 'call', 'ldloc.0', 'ret', 'ldloca.s', 'initobj', 'ldloc.0', 'ret')
    for name, index in selected.items():
        if not name.startswith('Config') or '`' in name:
            continue
        body = {}
        field_start, field_end = (definitions[i].struct.FieldList_Index for i in (index, index + 1))
        for row_id in method_range(index):
            method = metadata['methods'][row_id - 1]
            getter = method['name']
            if not getter.startswith('get_') or getter in ('get_pointerOffset', 'get_isValidConfig', 'get_fingerprint') or not method['rva']:
                continue
            method_row = md.MethodDef.rows[row_id - 1]
            signature = method_row.Signature.value
            if signature[:2] != b'\x20\x00':
                skipped['non-instance-getter'] += 1
                continue
            instructions = read_method_body_from_bytes(pe.get_data(method['rva'], 2048)).instructions
            if getter == 'get_bodySize' and len(instructions) == 2 and instructions[1].mnemonic == 'ret':
                size = integer_constant(instructions[0])
                if size is not None and size > 0:
                    sizes[name] = size
                continue
            try:
                field_type, _, base = signature_type(signature, 2)
            except ValueError:
                skipped['unsupported-return-type'] += 1
                continue
            if field_type == 'string':
                continue  # The adjacent VString getter retains the exact identity.
            if field_type == 'ConfigFloatValueInfo' and tuple(i.mnemonic for i in instructions) == inline_range_getter:
                parent = instructions[1].operand
                setter = instructions[11].operand
                struct_tokens = (instructions[5].operand, instructions[15].operand)
                offset = integer_constant(instructions[9])
                if (parent.table != 4 or not field_start <= parent.rid < field_end or
                        parent.value != instructions[8].operand.value or instructions[3].operand != instructions[14].offset or
                        setter.table != 6 or setter.rid != range_setter or
                        any(token.table != 2 or token.rid != range_index + 1 for token in struct_tokens) or
                        offset is None or offset < 0 or offset + 8 > sizes.get(name, 0)):
                    raise ValueError(f'Unverified inline range offset: {name}.{getter}')
                member = md.Field.rows[parent.rid - 1].struct
                if str(pe.net.strings.get(member.Name_StringIndex)) != '_pointerOffset':
                    raise ValueError(f'Inline range does not read the parent pointer: {name}.{getter}')
                body[getter[4:]] = {'type': field_type, 'offset': offset, 'inlineConfig': True,
                    'getterToken': hex(0x06000000 | row_id), 'setterToken': hex(setter.value)}
                continue
            reads = []
            for position, call in enumerate(instructions[3:], 3):
                if call.mnemonic != 'call' or call.operand.table not in (6, 0x2b):
                    continue
                target = call.operand.rid
                generic_type = None
                if call.operand.table == 0x2b:
                    spec = md.MethodSpec.rows[target - 1].struct
                    if spec.Method_CodedIndex & 1:
                        continue
                    target = spec.Method_CodedIndex >> 1
                    instantiation = pe.net.blobs.get(spec.Instantiation_BlobIndex).value
                    if instantiation[:2] == b'\x0a\x01':
                        try:
                            generic_type, _, _ = signature_type(instantiation, 2)
                        except ValueError:
                            continue
                helper = helpers.get(target)
                if helper is None:
                    continue
                load, field, constant = instructions[position - 3:position]
                offset = integer_constant(constant)
                if (load.mnemonic != 'ldarg.0' or field.mnemonic != 'ldfld' or
                        field.operand.table != 4 or not field_start <= field.operand.rid < field_end or offset is None or offset < 0):
                    continue
                member = md.Field.rows[field.operand.rid - 1]
                if str(pe.net.strings.get(member.struct.Name_StringIndex)) == '_pointerOffset':
                    reads.append((target, helper, offset, generic_type, position))
            if len(reads) != 1 or any(i.mnemonic.startswith(('br', 'switch', 'beq', 'bne', 'blt', 'bgt')) for i in instructions):
                skipped['computed-or-unsupported-getter'] += 1
                continue
            target, helper, offset, generic_type, position = reads[0]
            reader = READERS.get(helper)
            if helper in ('Read', 'ReadVType') and generic_type == field_type and field_type in ('MyFloat', 'MyVector3', 'Vector3'):
                reader = field_type
            is_enum = bool(base) and type_name(base)[0] == 'Enum'
            if is_enum:
                enums.add(field_type)
                if reader == 'long':
                    readers['Int64EnumTypes'].add(field_type)
            if reader is None:
                skipped['unsupported-native-reader'] += 1
                continue
            if reader != 'pointer' and (position != 3 or len(instructions) != 5 or instructions[-1].mnemonic != 'ret'):
                skipped['non-direct-native-reader'] += 1
                continue
            if reader == 'array' and field_type != f'ConfigArray<{generic_type}>':
                raise ValueError(f'Unexpected array signature: {name}.{getter}: {field_type}')
            if name in sizes and offset >= sizes[name]:
                raise ValueError(f'Getter lies outside current structure size: {name}.{getter}')
            # Keep the existing NativeFields reader identity contract. The exact
            # CLR tokens remain alongside the managed-image RVAs for auditing.
            reader_rva = metadata['methods'][target - 1]['rva']
            readers[reader].add(reader_rva)
            body[getter[4:]] = {'type': field_type, 'offset': offset, 'readerRva': reader_rva,
                'getterToken': hex(0x06000000 | row_id), 'readerToken': hex(0x06000000 | target), 'reader': helper}
        if body:
            layouts[name] = body
    if sizes.get('ConfigFloatValueInfo') != 8 or {
        key: (field['type'], field['offset']) for key, field in layouts.get('ConfigFloatValueInfo', {}).items()
    } != {'minDistance': ('float', 0), 'maxDistance': ('float', 4)}:
        raise ValueError('ConfigFloatValueInfo serialized layout differs from its float pair')
    counts = {'types': len(layouts), 'fields': sum(map(len, layouts.values())), 'skipped': dict(skipped)}
    write_json(args.out, {'build': report['dataBuild'], 'image': str(image), 'source': str(args.managed_report),
        'types': layouts, 'typeSizes': sizes, 'readers': {**{name: sorted(ids) for name, ids in readers.items()}, **abi},
        'enums': sorted(enums), 'runtimeEnums': runtime_enums, 'summary': counts, 'runtimeReady': False})
    print(json.dumps(counts))


if __name__ == '__main__':
    main()
