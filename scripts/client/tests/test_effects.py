import sys
import unittest
import json
import sqlite3
import tempfile
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from client.effect_compiler import compile_effect_node, run_effects
from client.source_graph import SourceGraph
from client.semantic import write_json
from client.formats import FormatError


class EffectCompilerTests(unittest.TestCase):
    def test_selects_flat_base_template_only_with_an_explicit_adapter(self):
        raw = {'formulaParams': {'formulaParamValues': []}, 'functionParams': [3500]}
        profile = {'id': 'test-profile', 'evidence': 'test-read-path', 'baseParameterSource': 'functionParams'}
        unresolved = compile_effect_node('cab:1', 'TDamageElementParams', raw, [], [], {})
        self.assertIsNone(unresolved['selectedParameterTemplate'])
        selected = compile_effect_node('cab:1', 'TDamageElementParams', raw, [], [], {}, profile)
        self.assertEqual(selected['selectedParameterTemplate']['values'], [3500])
        self.assertTrue(selected['selectedParameterTemplate']['requiresSkillLevelOverrides'])
        self.assertFalse(selected['runtimeReady'])

    def test_compiles_an_isolated_snapshot_from_a_read_only_index(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            candidates, snapshot, output = root / 'actions', root / 'snapshot', root / 'effects'
            graph = SourceGraph(candidates / 'source-index.sqlite')
            graph.close()
            db = sqlite3.connect(candidates / 'source-index.sqlite')
            for key, kind, script, raw in [
                ('cab:script', 'MonoScript', None, {'m_ClassName': 'TDamageElementParams'}),
                ('cab:effect', 'MonoBehaviour', 'cab:script', {'elementConfigId': 5,
                    'formulaParams': {'function_2': 2, 'formulaParamValues': [5000]}}),
            ]:
                db.execute('INSERT INTO objects(source,key,type,script,data) VALUES(?,?,?,?,?)',
                    ('source.json', key, kind, script, zlib.compress(json.dumps(raw).encode())))
            db.commit()
            db.close()
            write_json(candidates / 'action-catalog.json', {'snapshot': str(snapshot)})
            write_json(snapshot / 'Assets/ResourcesAssets/Config/NewTable/element_formula.json',
                       {'rows': [{'id': 2, 'functionOutput': 'self.ATK[0]*A/10000'}]})
            write_json(candidates / 'controls/1.json', {'forms': [{'id': '1:0',
                'mechanicObjects': [{'source': {'object': 'cab:effect'}}], 'events': []}]})
            before = (candidates / 'source-index.sqlite').read_bytes()
            report = run_effects(candidates, output)
            self.assertEqual(report['effectObjects'], 1)
            self.assertEqual(report['linkedDeclarations'], 1)
            self.assertEqual(report['runtimeReadyEffects'], 0)
            self.assertEqual((candidates / 'source-index.sqlite').read_bytes(), before)
            form = json.loads((output / 'form-effects.json').read_text())['forms'][0]
            self.assertEqual(form['effectObjects'], ['cab:effect'])
            write_json(snapshot / 'probe.json', {'packages': [{'build': 'new-build'}]})
            profile = root / 'profile.json'
            write_json(profile, {'id': 'old', 'sourceBuild': 'old-build',
                'baseParameterSource': 'functionParams', 'evidence': 'test'})
            with self.assertRaisesRegex(FormatError, 'does not cover'):
                run_effects(candidates, root / 'other-effects', profile)

    def test_links_formula_and_preserves_buff_lifecycle_without_runtime_claim(self):
        raw = {'formulaParams': {'function_1': 1, 'function_2': 0,
                                'formulaParamValues': [10000]},
               'functionParams': [10000], 'time': 10000, 'combineType': 3,
               'snapshot': 1, 'futureField': {'x': 9}}
        result = compile_effect_node('cab:1', 'TBuffElementParams', raw, ['source'], [],
                                     {1: [{'expression': 'G/10000'}]})
        self.assertEqual(result['status'], 'linked-declaration')
        self.assertEqual(result['formulaReferences'][1]['status'], 'declared-zero')
        self.assertEqual(result['lifecycleDeclaration']['time'], 10000)
        self.assertEqual(result['raw']['futureField'], {'x': 9})
        self.assertFalse(result['runtimeReady'])

    def test_ambiguous_missing_and_disagreeing_parameters_are_not_selected(self):
        raw = {'formulaParams': {'function_1': 1, 'function_2': 99, 'formulaParamValues': [1]},
               'functionParams': [2]}
        result = compile_effect_node('cab:1', 'TDamageElementParams', raw, [], [],
                                     {1: [{'expression': 'A'}, {'expression': 'B'}]})
        self.assertEqual({i['code'] for i in result['issues']},
                         {'formula-ambiguous', 'formula-missing', 'formula-parameter-layout-disagreement'})
        self.assertFalse(result['runtimeReady'])

    def test_reference_error_and_unknown_type_stay_explicit(self):
        result = compile_effect_node('cab:1', 'TFutureElementParams', {}, [],
            [{'field': '/inject/0', 'target': 'cab:2', 'error': 'reference-target-missing'}], {})
        self.assertEqual(result['kind'], 'unimplemented-element')
        self.assertEqual(result['status'], 'unresolved-declaration')
        self.assertFalse(result['runtimeReady'])
