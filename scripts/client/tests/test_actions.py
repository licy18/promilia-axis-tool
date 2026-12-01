import json
import struct
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from client.action_intake import parse_entries, run_actions
from client.action_compare import compare_actions
from client.formats import FormatError, parse_manifest
from client.intake import select_mechanism_dependencies
from client.semantic import write_json
from client.source_graph import SourceGraph, object_key, resolve_pointer


def ref(pid, fid=0):
    return {'m_FileID': fid, 'm_PathID': str(pid)}


def obj(pid, data, cab='CAB-main', kind='MonoBehaviour'):
    return {'pathId': str(pid), 'serializedFile': cab, 'type': kind, 'data': data}


def document(objects, externals=None):
    return {'kind': 'azpr-unity-raw-objects', 'objects': objects, 'failures': [],
            'externalFiles': externals or {'CAB-main': [{'fileId': 1, 'path': 'archive:/CAB-code/CAB-code'}]}}


def control(sid, track, variants=1):
    return {'m_Name': f'skill_control_{sid}', 'm_Script': ref(103, 1),
            'skillControlData': {'skillId': sid, 'framePerSecond': 60,
                'skillPlayers': [{'skillId': 0, 'frameCountDict': [{'key': 0, 'frameCount': 100}],
                                 'skillTrackDatas': [ref(track)], 'skillTrackDataPaths': []} for _ in range(variants)]}}


def track(pid, start=18, end=50, mute=0):
    return {'mute': mute, 'behaviorlineControl': [{'startFrame': start, 'endFrame': end, 'behaviorList': [ref(pid)]}]}


def bridge(target, index=0):
    return {'m_Script': ref(101, 1), 'm_Enabled': 1, 'behaviorIndex': 5, 'startFrame': 18, 'frameCount': 32,
            'allowAttack': 1, 'bridge': 0, 'type': 1, 'skillId': target, 'skillIndex': index, 'unknownCB3Field': 123}


class ActionsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.snapshot, self.out = self.root / 'snapshot', self.root / 'actions'
        tables = self.snapshot / 'Assets/ResourcesAssets/Config/NewTable'
        for name, rows in {
            'hero': [{'id': 17, 'name': 'Hero', 'attackSkill': 901, 'backupSkillList': '902'}],
            'pet': [{'id': 17, 'name': 'Pet', 'signatureSkillList': '1#903#1', 'fixedSkillList': '999#904'}],
            'skill': [{'id': sid, 'name': str(sid)} for sid in (901, 902, 903, 904)],
            'skill_level': [{'skillId': sid, 'level': 1, 'subSkillId': sid} for sid in (901, 902, 903, 904)],
            'skillsub_logic': [{'skillId': sid, 'coolDown': 800, 'newDimension': 'raw'} for sid in (901, 902, 903, 904)],
        }.items():
            write_json(tables / f'{name}.json', {'rows': rows})
        self.unity = self.snapshot / 'Unity'
        code = [obj(i, {'m_ClassName': name, 'm_Namespace': 'Game', 'm_AssemblyName': 'Game.dll'},
                    'CAB-code', 'MonoScript') for i, name in [(101, 'EventBridgeBehaviorData'),
                    (102, 'CreateBulletBehaviorData'), (103, 'SkillControlObject'), (104, 'FutureBehavior')]]
        write_json(self.unity / 'code.json', document(code, {}))
        self.main = document([obj(1, control(901, 2)), obj(2, track(3)), obj(3, bridge(902))])
        self.second = document([obj(11, control(902, 12)), obj(12, track(13)), obj(13, bridge(901))])
        self.pet = document([obj(21, control(903, 22)), obj(22, track(23)), obj(23, {'m_Script': ref(102, 1),
            'behaviorIndex': 8, 'startFrame': 18, 'bullets': [{'bulletId': 77, 'delayTime': 10}]})])
        self.fixed = document([obj(31, control(904, 32)), obj(32, track(33)), obj(33, {'m_Script': ref(104, 1),
            'behaviorIndex': 9, 'startFrame': 18, 'brandNewValue': 42})])
        for name, doc in [('main', self.main), ('second', self.second), ('pet', self.pet), ('fixed', self.fixed)]:
            write_json(self.unity / f'{name}.json', doc)

    def tearDown(self):
        self.temp.cleanup()

    def run_actions(self, **kwargs):
        return run_actions(self.snapshot, self.out, **kwargs)

    def read(self, name):
        return json.loads((self.out / name).read_text(encoding='utf-8'))

    def test_discovery_uses_current_ids_and_preserves_unclassified_slots(self):
        report = self.run_actions()
        self.assertEqual(report['owners'], {'hero': 1, 'kibo': 1})
        owner = self.read('owners/kibo-17.json')
        fixed = next(e for e in owner['entries'] if e['field'] == 'fixedSkillList')
        self.assertEqual(fixed['slot'], 999)
        self.assertEqual(fixed['scope'], 'fixed-unclassified')
        self.assertEqual(fixed['logicRows'][0]['raw']['newDimension'], 'raw')
        self.assertFalse(report['runtimeReady'])

    def test_cycle_and_backup_reachability_without_promoting_orphans(self):
        self.run_actions()
        owner = self.read('owners/hero-17.json')
        self.assertEqual(owner['graph']['entryForms'], ['901:0'])
        self.assertEqual(owner['graph']['conditionalReachableForms'], ['901:0', '902:0'])
        self.assertEqual(len(owner['graph']['cycles']), 1)
        candidate = self.read('controls/901.json')['forms'][0]
        self.assertEqual(candidate['transitions'][0]['startFrame'], 18)
        self.assertIsNone(candidate['effectiveOccupancyFrames'])
        self.assertEqual(candidate['events'][0]['payload']['unknownCB3Field'], 123)

    def test_bullet_launch_never_becomes_impact_and_unknown_event_is_retained(self):
        self.run_actions()
        event = self.read('controls/903.json')['forms'][0]['events'][0]
        self.assertEqual(event['kind'], 'projectile-spawn')
        self.assertIsNone(event['projectiles'][0]['impactFrame'])
        unknown = self.read('controls/904.json')['forms'][0]['events'][0]
        self.assertEqual(unknown['kind'], 'uninterpreted')
        self.assertEqual(unknown['payload']['brandNewValue'], 42)

    def test_resume_reuses_source_and_only_recompiles_changed_control(self):
        self.run_actions()
        unchanged = self.run_actions(resume=True)
        self.assertEqual(unchanged['compiledControls'], 0)
        self.assertEqual(unchanged['parsedSourceFiles'], 0)
        self.main['objects'][2]['data']['unknownCB3Field'] = 9999
        write_json(self.unity / 'main.json', self.main)
        changed = self.run_actions(resume=True)
        self.assertEqual(changed['compiledControls'], 1)
        self.assertEqual(changed['reusedControls'], 3)
        self.assertEqual(self.read('controls/901.json')['forms'][0]['events'][0]['payload']['unknownCB3Field'], 9999)

    def test_missing_script_is_resolved_on_resume(self):
        code = self.unity / 'code.json'
        saved = code.read_bytes()
        code.unlink()
        self.run_actions()
        self.assertIsNone(self.read('controls/901.json')['forms'][0]['events'][0]['scriptType'])
        code.write_bytes(saved)
        report = self.run_actions(resume=True)
        self.assertEqual(report['compiledControls'], 4)
        self.assertEqual(self.read('controls/901.json')['forms'][0]['events'][0]['kind'], 'input-window')

    def test_removed_source_never_reuses_old_actions(self):
        self.run_actions()
        (self.unity / 'main.json').unlink()
        self.run_actions(resume=True)
        self.assertEqual(self.read('controls/901.json')['forms'], [])

    def test_muted_and_disabled_behaviors_do_not_produce_transitions(self):
        self.main['objects'][1]['data']['mute'] = 1
        self.second['objects'][2]['data']['m_Enabled'] = 0
        write_json(self.unity / 'main.json', self.main)
        write_json(self.unity / 'second.json', self.second)
        self.run_actions()
        for sid in (901, 902):
            self.assertEqual(self.read(f'controls/{sid}.json')['forms'][0]['events'], [])

    def test_multiform_entry_selection_is_never_assumed(self):
        self.main['objects'][0]['data'] = control(901, 2, variants=2)
        write_json(self.unity / 'main.json', self.main)
        self.run_actions()
        owner = self.read('owners/hero-17.json')
        self.assertEqual(owner['entries'][0]['candidateForms'], ['901:0', '901:1'])
        self.assertEqual(self.read('controls/901.json')['forms'][1]['selection'], 'requires-entry-or-transition-condition')

    def test_conflicting_object_is_not_silently_selected(self):
        changed = json.loads(json.dumps(self.main))
        changed['objects'][0]['data']['skillControlData']['framePerSecond'] = 30
        write_json(self.unity / 'conflict.json', changed)
        self.run_actions()
        self.assertEqual(self.read('controls/901.json')['issues'][0]['code'], 'control-ambiguous')

    def test_new_conflict_invalidates_cached_control(self):
        self.run_actions()
        changed = json.loads(json.dumps(self.main))
        changed['objects'][0]['data']['skillControlData']['framePerSecond'] = 30
        write_json(self.unity / 'conflict.json', changed)
        self.run_actions(resume=True)
        self.assertEqual(self.read('controls/901.json')['issues'][0]['code'], 'control-ambiguous')

    def test_added_bullet_definition_invalidates_affected_control(self):
        self.run_actions()
        write_json(self.unity / 'bullet.json', document([obj(88, {'bulletId': 77, 'm_Script': ref(104, 1)})]))
        report = self.run_actions(resume=True)
        self.assertEqual(report['compiledControls'], 1)
        self.assertEqual(report['reusedControls'], 3)
        event = self.read('controls/903.json')['forms'][0]['events'][0]
        self.assertEqual(event['projectiles'][0]['objects'], ['cab-main:88'])

    def test_edited_generated_control_is_rebuilt_from_source(self):
        self.run_actions()
        path = self.out / 'controls/901.json'
        doc = self.read('controls/901.json')
        doc['forms'][0]['events'][0]['frame'] = 999
        write_json(path, doc)
        report = self.run_actions(resume=True)
        self.assertEqual(report['compiledControls'], 1)
        self.assertEqual(self.read('controls/901.json')['forms'][0]['events'][0]['frame'], 18)

    def test_review_embedded_data_cannot_inject_script(self):
        tables = self.snapshot / 'Assets/ResourcesAssets/Config/NewTable'
        doc = json.loads((tables / 'hero.json').read_text(encoding='utf-8'))
        doc['rows'][0]['name'] = '</script><script>window.injected=true</script>'
        write_json(tables / 'hero.json', doc)
        self.run_actions()
        html = (self.out / 'action-review.html').read_text(encoding='utf-8')
        self.assertNotIn('</script><script>window.injected=true', html)
        self.assertIn('simulationReady:false', html)

    def test_external_file_scope_and_large_path_ids(self):
        pid = 2**60 + 123
        target, error = resolve_pointer('CAB-a', [{'fileId': 1, 'path': 'archive:/CAB-b/CAB-b'}], ref(pid, 1))
        self.assertEqual(target, f'cab-b:{pid}')
        self.assertIsNone(error)
        self.assertNotEqual(target, object_key('CAB-a', pid))
        self.assertEqual(resolve_pointer('CAB-a', [], ref(pid, 9))[1], 'external-file-id-missing')

    def test_duplicate_same_object_is_deduplicated(self):
        write_json(self.unity / 'copy.json', self.main)
        self.run_actions()
        self.assertEqual(len(self.read('controls/901.json')['forms']), 1)

    def test_invalid_entry_retained_and_requested_owner_not_found_fails(self):
        entries, errors = parse_entries('9#123#1|bad#REF!|3#124', 'slots')
        self.assertEqual([e['skillId'] for e in entries], [123, 124])
        self.assertEqual(len(errors), 1)
        with self.assertRaises(FormatError):
            self.run_actions(owners=['hero:999'])

    def test_output_source_overlap_is_rejected(self):
        with self.assertRaises(FormatError):
            run_actions(self.snapshot, self.snapshot / 'actions')

    def test_manifest_asset_dependencies_are_distinct_from_reverse_references(self):
        from test_intake import integer, text
        raw = struct.pack('<I', 0x594F4F) + text('2.3.1') + bytes(3) + integer(0) * 2
        raw += text('ScriptableBuildPipeline') + text('future') + text('cb3') + text('test')
        raw += integer(1) + struct.pack('<iiiiII', 0, 123, 0, 1, 0, 0)
        raw += integer(1) + integer(1)  # asset 0 depends on bundle 1
        raw += integer(2)
        for i in range(2):
            raw += struct.pack('<qIiiiiiIqIiBBBB', 10, 0, 0, 1 if i == 0 else 0, 0, 0, 1, 0, i*10, 0, i, 0, 0, 0, 0)
        raw += integer(0) + integer(1) + text('logical')
        raw += integer(1) + text('pack') + text('opaque') + struct.pack('<qI', 20, 0)
        raw += integer(2) + text('battle_skill') + text('shared_subskill')
        doc = parse_manifest(raw)
        self.assertEqual(doc['records'][0]['dependencyIds'], [1])
        self.assertEqual(doc['records'][0]['referenceIds'], [])
        records = [{**r, 'package': 'future'} for r in doc['records']]
        added, deferred = select_mechanism_dependencies(records, [records[0]])
        self.assertEqual([r['index'] for r in added], [1])
        self.assertEqual(deferred, [])

    def test_missing_track_and_later_added_dependency_recompile(self):
        pending = self.main['objects'].pop(1)
        write_json(self.unity / 'main.json', self.main)
        self.run_actions()
        self.assertEqual(self.read('controls/901.json')['forms'][0]['issues'][0]['code'], 'track-reference-unresolved')
        write_json(self.unity / 'shared.json', document([pending]))
        changed = self.run_actions(resume=True)
        self.assertEqual(changed['compiledControls'], 1)
        self.assertEqual(len(self.read('controls/901.json')['forms'][0]['events']), 1)

    def test_element_switch_and_summon_dependencies_are_not_given_fixed_hit_times(self):
        code = json.loads((self.unity / 'code.json').read_text(encoding='utf-8'))
        code['objects'].extend([obj(105, {'m_ClassName': 'TSwitchSkillIndexElementParams'}, 'CAB-code', 'MonoScript'),
                               obj(106, {'m_ClassName': 'TSummonElementParams'}, 'CAB-code', 'MonoScript')])
        write_json(self.unity / 'code.json', code)
        self.main['objects'][2]['data']['elements'] = [ref(80), ref(81)]
        self.main['objects'].extend([obj(80, {'m_Script': ref(105, 1), 'skillID': 904, 'subSkillIndex': 0,
                                            'elementConfigId': 500, 'duration': 999}),
                                    obj(81, {'m_Script': ref(106, 1), 'summonUnitId': 555})])
        write_json(self.unity / 'main.json', self.main)
        write_json(self.snapshot / 'Assets/ResourcesAssets/Config/NewTable/battlefield_item.json',
                   {'rows': [{'id': 555, 'skillList': '1#903'}]})
        self.run_actions()
        form = self.read('controls/901.json')['forms'][0]
        edge = next(e for e in form['transitions'] if e['targetControlSkillId'] == 904)
        self.assertIsNone(edge['startFrame'])
        self.assertEqual(form['summons'][0]['executor'], 'summoned-entity')
        self.assertEqual(form['summons'][0]['skillDeclarations'][0]['skillId'], 903)
        self.assertNotIn('903:0', self.read('owners/hero-17.json')['graph']['conditionalReachableForms'])

    def test_preload_element_is_not_promoted_to_an_executed_event(self):
        self.main['objects'][0]['data']['skillResourceMaps'] = [{'bulletElements': [600], 'elements': [ref(87)]}]
        self.main['objects'].append(obj(87, {'elementConfigId': 600, 'm_Script': ref(104, 1)}))
        write_json(self.unity / 'main.json', self.main)
        self.run_actions()
        form = self.read('controls/901.json')['forms'][0]
        preload = next(x for x in form['preloadResources'] if x['kind'] == 'bullet-element')
        self.assertEqual(preload['objects'], ['cab-main:87'])
        self.assertEqual(preload['activation'], 'preload-only')
        self.assertIsNone(preload['impactFrame'])
        self.assertNotIn('cab-main:87', [x['source']['object'] for x in form['mechanicObjects']])

    def test_comparison_is_independent_and_counts_unassigned_resources_separately(self):
        write_json(self.unity / 'extra.json', document([obj(91, control(999, 92))]))
        self.run_actions()
        baseline = self.root / 'baseline.json'
        write_json(baseline, {'controlBindings': [{'controlSkillId': sid, 'frameRate': 60,
            'variants': [{'subSkillIndex': 0, 'playerSkillId': 0, 'frameCounts': [{'key': 0, 'frameCount': 100}]}]}
            for sid in (901, 999)]})
        result = compare_actions(self.out, baseline, self.root / 'comparison')
        self.assertEqual(result['matchedForms'], 2)
        self.assertEqual(result['inventoryOnlyMatches'], ['999:0'])
        self.assertFalse(result['runtimeReady'])
        write_json(self.out / 'report.json', {'status': 'running'})
        with self.assertRaises(ValueError):
            compare_actions(self.out, baseline, self.root / 'running-comparison')

    def test_atomic_json_write_near_windows_path_limit(self):
        parent = self.root / ('folder-' + 'x' * 90)
        stem_length = max(1, 248 - len(str(parent)) - 1 - len('.json'))
        path = parent / ('r' * stem_length + '.json')
        write_json(path, {'preserved': '中文资源'})
        self.assertEqual(json.loads(path.read_text(encoding='utf-8')), {'preserved': '中文资源'})
        self.assertEqual(list(parent.glob('*.tmp')), [])


if __name__ == '__main__':
    unittest.main()
