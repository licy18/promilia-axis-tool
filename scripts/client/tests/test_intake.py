import json
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from client.formats import FormatError, detect_payload, detect_protobuf_descriptor, normalize_windows_prefix, parse_lrgb, parse_manifest, safe_child
from client.intake import decode_record, inspect_client, run_ingest
from client.semantic import build_catalog, compare_snapshots, project_snapshot, write_json
from client.code_index import index_code


def text(value):
    value = value.encode()
    return struct.pack('<H', len(value)) + value


def integer(value):
    return struct.pack('<i', value)


def compact_text(value):
    value = value.encode()
    return bytes([0x16, len(value)]) + value


def lrgb():
    comments = compact_text('identity') + compact_text('new dimension')
    types = compact_text('int64') + compact_text('string')
    names = compact_text('id') + compact_text('unknownGrowth')
    row = b'\x0c' + struct.pack('>q', 2**60 + 1) + compact_text('preserved')
    body = struct.pack('>H', len(row) + 2) + row
    return b'LRGB1001' + struct.pack('>7I', 2, 0, 0, len(comments), len(types), len(names), len(body)) + comments + types + names + body


def client(root, entries, version='2.3.1', package='raw_nostreaming_package', prefix='futurecb3'):
    directory = root / package
    directory.mkdir(parents=True)
    payload = b'prefix!'
    records = []
    for name, data in entries:
        records.append(struct.pack('<qIiiiiiIqIiBBBB', len(data), 0, 0, 0, 0, 0, 1, 0, len(payload), 0, 0, 1, 0, 0, 0))
        payload += data
    manifest = struct.pack('<I', 0x594F4F) + text(version) + bytes(3) + integer(0) * 2
    manifest += text('RawFileBuildPipeline') + text(package) + text('next-client') + text('test')
    manifest += integer(0) + integer(0) + integer(len(records)) + b''.join(records) + integer(0)
    manifest += integer(1) + text('logical') + integer(1) + text('pack') + text('not-an-authority-hash') + struct.pack('<qI', len(payload), 0)
    manifest += integer(len(entries)) + b''.join(text(name) for name, _ in entries)
    (directory / f'{prefix}_{package}_next.bytes').write_bytes(manifest)
    (directory / 'pack').write_bytes(payload)
    return directory


class IntakeTest(unittest.TestCase):
    def test_installed_hotfix_manifest_and_payload_precede_builtin(self):
        data_root = self.source / 'Game_Data'
        builtin = client(data_root / 'StreamingAssets/.res', [('old_table', lrgb())])
        old = next(builtin.glob('*.bytes'))
        old.rename(builtin / 'cn_raw_nostreaming_package_100.bytes')
        update = client(self.root / 'update', [('new_table', lrgb())])
        hotfix = data_root / '.res/raw_nostreaming_package'
        (hotfix / 'ManifestFiles').mkdir(parents=True)
        (hotfix / 'BundleFiles').mkdir()
        manifest = hotfix / 'ManifestFiles/cn_raw_nostreaming_package_200.bytes'
        manifest.write_bytes(next(update.glob('*.bytes')).read_bytes())
        (hotfix / 'BundleFiles/pack').write_bytes((update / 'pack').read_bytes())
        probe = inspect_client(self.source)
        self.assertEqual(probe['packages'][0]['manifest'], str(manifest))
        self.assertEqual(probe['records'][0]['logicalPath'], 'new_table')
        self.assertEqual(probe['records'][0]['packageDir'], str(hotfix / 'BundleFiles'))
        self.assertEqual(inspect_client(manifest)['records'][0]['packageDir'], str(hotfix / 'BundleFiles'))
        self.assertEqual(inspect_client(hotfix)['records'][0]['packageDir'], str(hotfix / 'BundleFiles'))
        self.assertEqual(inspect_client(hotfix.parent)['records'][0]['packageDir'], str(hotfix / 'BundleFiles'))
        old_probe = inspect_client(self.source, ['cn_raw_nostreaming_package_100.bytes'])
        self.assertEqual(old_probe['records'][0]['logicalPath'], 'old_table')
        self.assertEqual(old_probe['records'][0]['packageDir'], str(builtin))
        (hotfix / 'BundleFiles/pack').unlink()
        self.assertEqual(inspect_client(self.source)['records'][0]['packageDir'], str(builtin))

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.source = self.root / 'client'
        self.output = self.root / 'export'

    def tearDown(self):
        self.temp.cleanup()

    def test_new_prefix_xor_language_and_nonzero_slice(self):
        data = lrgb()
        client(self.source, [('brand_resourceslang_zz_table_lang_hero_bytes', bytes(b ^ 0x73 for b in data)),
                             ('brand_resourcesassets_config_newtable_new_growth_bytes', data)])
        result = run_ingest(self.source, self.output, client_id='cb3-test')
        self.assertEqual(result['status'], 'complete')
        self.assertEqual(result['tables'], 2)
        table = json.loads((self.output / 'Assets/ResourcesAssets/Config/NewTable/new_growth.json').read_text())
        self.assertEqual(table['rows'][0]['id'], str(2**60 + 1))
        self.assertEqual(table['rows'][0]['unknownGrowth'], 'preserved')
        self.assertTrue((self.output / 'Assets/ResourcesLang/zz/Table/lang_hero.json').is_file())
        self.assertFalse(result['runtimeReady'])
        again = run_ingest(self.source, self.output, client_id='cb3-test', resume=True)
        self.assertEqual(again['reused'], 2)

    def test_missing_pack_is_partial_and_can_resume(self):
        package = client(self.source, [('new_table', lrgb())])
        data = (package / 'pack').read_bytes()
        (package / 'pack').unlink()
        failed = run_ingest(self.source, self.output, client_id='new')
        self.assertEqual(failed['status'], 'partial')
        self.assertEqual(failed['counts']['failed'], 1)
        needed = json.loads((self.output / 'needed-pack-files.json').read_text())
        self.assertEqual(needed[0]['code'], 'pack-missing')
        (package / 'pack').write_bytes(data)
        done = run_ingest(self.source, self.output, client_id='new', resume=True)
        self.assertEqual(done['status'], 'complete')

    def test_unknown_format_preserved_and_no_guess(self):
        client(self.source, [('unknown', b'new-encrypted-schema')])
        result = run_ingest(self.source, self.output, client_id='new')
        self.assertEqual(result['status'], 'partial')
        self.assertEqual((self.output / 'Unresolved/unknown.bin').read_bytes(), b'new-encrypted-schema')
        self.assertEqual(result['failures'][0]['format'], 'unknown')

    def test_ambiguous_manifest_requires_explicit_selection(self):
        package = client(self.source, [('new', lrgb())])
        original = next(package.glob('*.bytes'))
        second = package / 'old_raw_nostreaming_package_previous.bytes'
        second.write_bytes(original.read_bytes())
        probe = inspect_client(self.source)
        self.assertEqual(probe['issues'][0]['code'], 'ambiguous-manifest')
        self.assertEqual(probe['records'], [])
        probe = inspect_client(self.source, [original.name])
        self.assertEqual(len(probe['records']), 1)

    def test_unsupported_manifest_does_not_block_other_packages(self):
        client(self.source, [('new', lrgb())], version='9.0.0')
        client(self.source, [('battle', lrgb())], package='default_package')
        probe = inspect_client(self.source)
        self.assertEqual(probe['status'], 'partial')
        self.assertEqual(len(probe['records']), 1)
        self.assertTrue(any('9.0.0' in issue.get('error', '') for issue in probe['issues']))

    def test_renamed_package_and_manifest_are_discovered_by_format(self):
        directory = client(self.source, [('future_growth', lrgb())], package='future_tables')
        manifest = next(directory.glob('*.bytes'))
        manifest.rename(directory / 'next.manifest')
        report = run_ingest(self.source, self.output, client_id='future')
        self.assertEqual(report['status'], 'complete')
        self.assertEqual(report['tables'], 1)

    def test_path_escape_rejected_and_output_protected(self):
        for path in ('../escape', 'C:\\escape', '/escape', 'a/../../escape', 'a\\..\\escape'):
            with self.assertRaises(FormatError):
                safe_child(self.output, path)
        client(self.source, [('x', lrgb())])
        with self.assertRaises(FormatError):
            run_ingest(self.source, self.source / 'output', client_id='x')
        self.output.mkdir()
        (self.output / 'keep').write_text('keep')
        with self.assertRaises(FormatError):
            run_ingest(self.source, self.output, client_id='x')
        self.assertEqual((self.output / 'keep').read_text(), 'keep')

    @unittest.skipUnless(sys.platform == 'win32', 'Windows extended path normalization')
    def test_extended_windows_paths_keep_the_same_containment_boundary(self):
        normal = self.output.resolve()
        extended = Path('\\\\?\\' + str(normal))
        self.assertEqual(normalize_windows_prefix(extended), normal)
        self.assertEqual(safe_child(extended, 'Assets/table.json'), normal / 'Assets/table.json')
        with self.assertRaises(FormatError):
            safe_child(extended, '..\\escape.json')

    def test_resume_does_not_mix_revised_source(self):
        package = client(self.source, [('x', lrgb())])
        run_ingest(self.source, self.output, client_id='x')
        (package / 'pack').write_bytes((package / 'pack').read_bytes() + b'x')
        with self.assertRaisesRegex(FormatError, 'previously exported source changed'):
            run_ingest(self.source, self.output, client_id='x', resume=True)

    def test_source_changed_after_probe_is_not_exported_as_a_consistent_snapshot(self):
        package = client(self.source, [('x', lrgb())])
        record = inspect_client(self.source)['records'][0]
        (package / 'pack').write_bytes((package / 'pack').read_bytes() + b'changed')
        with self.assertRaisesRegex(FormatError, 'source changed after indexing'):
            decode_record(record, self.output, None, 10)

    def test_output_collision_preserves_both_tables(self):
        client(self.source, [('a_resourcesassets_config_newtable_growth_bytes', lrgb()),
                             ('b_resourcesassets_config_newtable_growth_bytes', lrgb())])
        report = run_ingest(self.source, self.output, client_id='x')
        self.assertEqual(report['tables'], 2)
        self.assertEqual(len(list((self.output / 'Assets/Conflicts').rglob('*.json'))), 2)

    def test_language_lua_does_not_relocate_the_corresponding_lrgb_table(self):
        client(self.source, [('a_resourceslang_cht_table_lang_hero_bytes', lrgb()),
                             ('a_resourceslang_cht_lua_64_lang_lang_hero_lua_bytes', b'\x1bLua\x53\x00data')])
        report = run_ingest(self.source, self.output, client_id='x', lua_mode='bytecode')
        self.assertEqual(report['tables'], 1)
        self.assertTrue((self.output / 'Assets/ResourcesLang/cht/Table/lang_hero.json').is_file())
        self.assertFalse((self.output / 'Assets/Conflicts').exists())

    def test_truncated_and_invalid_lrgb_rejected(self):
        for data in (lrgb()[:-1], b'LRGB1001', lrgb()[:8] + b'\xff' * 28):
            with self.assertRaises(FormatError):
                parse_lrgb(data)
        kind, data, key = detect_payload(bytes(b ^ 0x40 for b in lrgb()))
        self.assertEqual((kind, key), ('lrgb', 0x40))
        self.assertEqual(parse_lrgb(data)['rowCount'], 1)

    def test_lua_prefix_and_xor_json_detection(self):
        chunk = b'\x1bLua\x53\x00\x19\x93\r\n\x1a\n'
        kind, decoded, key = detect_payload(bytes(byte ^ 0x72 for byte in bytes(range(128)) + chunk))
        self.assertEqual((kind, key, decoded), ('lua', 0x72, chunk))
        kind, decoded, key = detect_payload(bytes(byte ^ 0x61 for byte in b'{"new": true}'))
        self.assertEqual((kind, key), ('json', 0x61))
        self.assertEqual(json.loads(decoded), {'new': True})

    def test_protobuf_descriptor_is_exported_without_guessing_field_semantics(self):
        descriptor = b'\x0a\x0cbattle.proto'
        wire = b'\x0a' + bytes([len(descriptor)]) + descriptor
        result = detect_protobuf_descriptor(bytes(byte ^ 0x67 for byte in wire))
        self.assertEqual(result[0], wire)
        self.assertEqual(result[2], 0x67)
        self.assertEqual(result[1][0]['nestedWireCandidate'][0]['text'], 'battle.proto')
        self.assertIsNone(detect_protobuf_descriptor(wire[:-1]))


class SemanticTest(unittest.TestCase):
    def test_nested_enum_names_remain_distinct_in_code_index(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dump = root / 'dump.cs'
            dump.write_text('public enum EventBridgeBehaviorData.EContinuousAttackType\n{\n'
                            ' public const EventBridgeBehaviorData.EContinuousAttackType Immediately = 9;\n}\n'
                            'public enum EventBridgeBehaviorData.ESkillInterruptBehavior\n{\n'
                            ' public const EventBridgeBehaviorData.ESkillInterruptBehavior CastSkill = 7;\n}\n', encoding='utf-8')
            result = index_code(dump, root / 'code')
            self.assertEqual([entry['name'] for entry in result['types']],
                             ['EventBridgeBehaviorData.EContinuousAttackType', 'EventBridgeBehaviorData.ESkillInterruptBehavior'])

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def snapshot(self, name, rows, fields=None):
        root = self.root / name
        write_json(root / 'Assets/equipment.json', {'fields': fields or [], 'rows': rows})
        write_json(root / 'catalog.json', build_catalog(root / 'Assets', name))
        return root

    def test_row_reordering_is_not_a_mechanism_change(self):
        before = self.snapshot('old', [{'id': 1, 'value': 5}, {'id': 2, 'value': 6}])
        after = self.snapshot('new', [{'id': 2, 'value': 6}, {'id': 1, 'value': 5}])
        diff = compare_snapshots(before, after, self.root / 'diff')
        self.assertEqual(diff['changedTableCount'], 0)

    def test_path_case_changes_are_not_reported_as_table_removal(self):
        before = self.snapshot('old', [{'id': 1, 'Value': 5}])
        after = self.snapshot('new', [{'id': 1, 'Value': 5}])
        table = before / 'Assets/equipment.json'
        temporary = before / 'Assets/renamed.json'
        table.rename(temporary)
        temporary.rename(before / 'Assets/Equipment.json')
        write_json(before / 'catalog.json', build_catalog(before / 'Assets', 'old'))
        self.assertEqual(compare_snapshots(before, after, self.root / 'diff')['changedTableCount'], 0)

    def test_declared_int64_number_and_lossless_string_are_the_same_value(self):
        fields = [{'name': 'id', 'type': 'int64', 'comment': 'ID'}]
        before = self.snapshot('old', [{'id': 2**60 + 1}], fields)
        after = self.snapshot('new', [{'id': str(2**60 + 1)}], fields)
        self.assertEqual(compare_snapshots(before, after, self.root / 'diff')['changedTableCount'], 0)

    def test_unity_damage_field_and_lua_changes_are_visible(self):
        before = self.snapshot('old', [])
        after = self.snapshot('new', [])
        write_json(before / 'Unity/skill.json', {'objects': [{'damageType': 1}]})
        write_json(after / 'Unity/skill.json', {'objects': [{'damageType': 2, 'growth': 5}]})
        (before / 'Lua').mkdir()
        (after / 'Lua').mkdir()
        (before / 'Lua/formula.lua').write_text('return 1')
        (after / 'Lua/formula.lua').write_text('return 2')
        diff = compare_snapshots(before, after, self.root / 'diff')
        self.assertEqual(diff['changedResourceCount'], 2)
        unity = next(row for row in diff['resourceChanges'] if row['path'].endswith('.json'))
        self.assertIn('/objects/0/damageType', unity['changedFieldSamples'])

    def test_fields_rows_types_and_new_cultivation_are_preserved(self):
        before = self.snapshot('old', [{'id': 1, 'physical': 0.2, 'value': True}, {'id': 2}])
        after = self.snapshot('new', [{'id': 1, 'growth': {'level': [1, 2]}, 'value': 1}, {'id': 3}])
        diff = compare_snapshots(before, after, self.root / 'diff')
        table = diff['changes'][0]
        self.assertEqual((table['addedRows'], table['removedRows'], table['changedRows']), (1, 1, 1))
        self.assertIn('physical', table['schema']['removed'])
        self.assertIn('growth', table['schema']['added'])
        mapping = self.root / 'mapping.json'
        write_json(mapping, {'collections': {'equipment': {'table': 'equipment.json', 'fields': {'id': 'id'}}}})
        projected = project_snapshot(after, self.root / 'projected', mapping)
        self.assertEqual(projected['collections']['equipment']['items'][0]['raw']['growth']['level'], [1, 2])
        self.assertFalse(projected['runtimeReady'])

    def test_mapping_missing_field_fails_and_corrupt_table_is_partial(self):
        root = self.snapshot('client', [{'id': 1}])
        mapping = self.root / 'mapping.json'
        write_json(mapping, {'collections': {'x': {'table': 'equipment.json', 'fields': {'level': 'absent'}}}})
        with self.assertRaises(FormatError):
            project_snapshot(root, self.root / 'out', mapping)
        (root / 'Assets/broken.json').write_text('{broken')
        catalog = build_catalog(root / 'Assets', 'client')
        self.assertEqual(len(catalog['issues']), 1)
        self.assertEqual(catalog['tableCount'], 1)

    def test_binary_targets_use_current_dump_locations(self):
        dump = self.root / 'dump.cs'
        dump.write_text('public class FormulaUtility\n{\npublic float newRate; // 0x20\n// RVA: 0xABC Offset: 0x123 VA: 0xABC\npublic float CalculateUnifiedDamage() { }\n}\npublic class Unrelated\n{\npublic int skip;\n}\n', encoding='utf-8')
        result = index_code(dump, self.root / 'code')
        self.assertEqual(result['selectedTypes'], 1)
        self.assertEqual(result['types'][0]['methods'][0]['location']['rva'], '0xABC')
        self.assertFalse(result['runtimeReady'])

    def test_unity_surrogate_strings_round_trip_without_replacement(self):
        target = self.root / 'unicode.json'
        value = {'name': '中文\udcff'}
        write_json(target, value)
        self.assertEqual(json.loads(target.read_text(encoding='utf-8')), value)


class LuaDecompilerQualityTest(unittest.TestCase):
    def decode(self, directory, fallback_text=None, primary_text='local r2_0\nr2_0(self, index)\n'):
        root = Path(directory)
        payload = b'\x1bLua\x53\x00bytecode-fixture'
        (root / 'pack').write_bytes(payload)
        record = {'packageDir': str(root), 'file': 'pack', 'offset': 0, 'size': len(payload), 'logicalPath': 'battle-manager'}
        def process(command, **_kwargs):
            if command[0] == 'primary.exe':
                Path(command[-1]).write_text(primary_text, encoding='utf-8')
                return SimpleNamespace(returncode=0, stdout=b'', stderr=b'')
            return SimpleNamespace(returncode=0, stdout=fallback_text.encode('utf-8'), stderr=b'')
        with patch('client.intake.subprocess.run', side_effect=process) as run:
            result = decode_record(record, root / 'out', Path('primary.exe'), 1, lua_mode='all',
                java_fallback=(Path('java.exe'), Path('unluac.jar')) if fallback_text is not None else None)
        self.assertEqual((root / 'pack').read_bytes(), payload)
        return result, root / 'out', run.call_count

    def test_exit_zero_nil_call_uses_fallback_and_preserves_failed_output(self):
        with tempfile.TemporaryDirectory() as directory:
            text = 'return AzurWorld.playerMgr.myPlayerUnitAdapter:SwitchFormationMainControlIndex(index)\n'
            result, output, calls = self.decode(directory, text)
            self.assertEqual((result['status'], result['decompiler'], calls), ('exported', 'java-unluac', 2))
            self.assertIn('uninitialized local', result['primaryDecompilerError'])
            self.assertEqual((output / 'Lua/battle-manager.lua').read_text(encoding='utf-8'), text)
            self.assertIn('local r2_0', (output / result['diagnosticOutputs'][0]).read_text(encoding='utf-8'))

    def test_exit_zero_nil_field_argument_uses_fallback_for_observed_cooldown_pattern(self):
        broken='local r4_4\nlocal r4_5 = r4_3(r4_4.coolTime)\n'
        fixed='local coolDown = skill.coolDown\nreturn C_MyFloatUtility.GetFloat(coolDown.coolTime)\n'
        with tempfile.TemporaryDirectory() as directory:
            result,output,calls=self.decode(directory,fixed,broken)
            self.assertEqual((result['status'],result['decompiler'],calls),('exported','java-unluac',2))
            self.assertIn('uninitialized local',result['primaryDecompilerError'])
            self.assertEqual((output/'Lua/battle-manager.lua').read_text(encoding='utf-8'),fixed)
            self.assertIn('r4_4.coolTime',(output/result['diagnosticOutputs'][0]).read_text(encoding='utf-8'))

    def test_nil_field_argument_without_fallback_stays_partial(self):
        with tempfile.TemporaryDirectory() as directory:
            result,output,_calls=self.decode(directory,primary_text='local r4_4\nlocal r4_5 = GetFloat(r4_4["coolTime"])\n')
            self.assertEqual((result['status'],result['decompilation']),('partial','failed'))
            self.assertFalse((output/'Lua/battle-manager.lua').exists())

    def test_initialized_or_nil_guarded_field_argument_is_kept(self):
        for text in ['local r4_4 = skill.coolDown\nlocal r4_5 = GetFloat(r4_4.coolTime)\n',
                     'local r4_4\nlocal r4_5 = GetFloat(r4_4 and r4_4.coolTime)\n']:
            with self.subTest(text=text),tempfile.TemporaryDirectory() as directory:
                result,output,calls=self.decode(directory,primary_text=text)
                self.assertEqual((result['status'],calls),('exported',1))
                self.assertEqual((output/'Lua/battle-manager.lua').read_text(encoding='utf-8'),text)

    def test_nil_call_without_a_valid_fallback_stays_partial(self):
        for fallback in [None, 'local r3_0\nr3_0(self)\n']:
            with self.subTest(fallback=fallback), tempfile.TemporaryDirectory() as directory:
                result, output, _calls = self.decode(directory, fallback)
                self.assertEqual((result['status'], result['decompilation']), ('partial', 'failed'))
                self.assertFalse((output / 'Lua/battle-manager.lua').exists())
                self.assertTrue((output / 'Lua/battle-manager.luac').is_file())
                self.assertTrue(all((output / path).is_file() for path in result['diagnosticOutputs']))

    def test_resume_repairs_old_false_success_without_reexporting_valid_lua(self):
      for broken in ['local r2_0\nr2_0(self)\n','local r4_4\nlocal r4_5 = GetFloat(r4_4.coolTime)\n']:
        with self.subTest(broken=broken),tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source, output = root / 'source', root / 'output'
            client(source, [('rn_assets_resourcesassets_lua_64_src_battle_manager_lua_bytes', b'\x1bLua\x53\x00data')])
            primary = ['return 1\n']
            def process(command, **_kwargs):
                if command[0] == 'primary.exe':
                    Path(command[-1]).write_text(primary[0], encoding='utf-8')
                    return SimpleNamespace(returncode=0, stdout=b'', stderr=b'')
                return SimpleNamespace(returncode=0, stdout=b'return 2\n', stderr=b'')
            options = dict(client_id='cache', decompiler=Path('primary.exe'), lua_mode='all', jobs=1,
                java_fallback=(Path('java.exe'), Path('unluac.jar')))
            with patch('client.intake.subprocess.run', side_effect=process) as run:
                run_ingest(source, output, **options)
                cached = next((output / 'Lua').glob('*.lua'))
                primary[0] = broken
                cached.write_text(primary[0], encoding='utf-8')
                repaired = run_ingest(source, output, resume=True, **options)
                self.assertEqual(repaired['reused'], 0)
                self.assertEqual(cached.read_text(encoding='utf-8'), 'return 2\n')
                reused = run_ingest(source, output, resume=True, **options)
                self.assertEqual(reused['reused'], 1)
                self.assertEqual(run.call_count, 3)


if __name__ == '__main__':
    unittest.main()
