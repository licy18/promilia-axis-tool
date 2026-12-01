import json
import sqlite3
import sys
import tempfile
import unittest
import zlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from client.control_supplement import compile_control_supplement
from client.source_graph import SourceGraph
from client.semantic import write_json
from client.effect_compiler import run_effects


class ControlSupplementTests(unittest.TestCase):
    def test_compiles_only_requested_control_without_modifying_the_index(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            candidates, snapshot = root / 'actions', root / 'snapshot'
            snapshot.mkdir()
            graph = SourceGraph(candidates / 'source-index.sqlite')
            script = {'m_ClassName': 'SkillControlConfig', 'm_Namespace': 'Test', 'm_AssemblyName': 'Test'}
            control = {'skillControlData': {'framePerSecond': 60, 'skillId': 9,
                'skillPlayers': [{'skillId': 9, 'frameCountDict': [{'key': 0, 'frameCount': 10}], 'skillTrackDatas': []}]}}
            for key, kind, script_key, control_id, data in [
                ('cab:1', 'MonoScript', None, None, script),
                ('cab:2', 'MonoBehaviour', 'cab:1', 9, control),
            ]:
                graph.db.execute('INSERT INTO objects(source,key,type,script,control_id,data) VALUES(?,?,?,?,?,?)',
                    ('source.json', key, kind, script_key, control_id, zlib.compress(json.dumps(data).encode())))
            graph.db.commit()
            graph.close()
            write_json(candidates / 'action-catalog.json', {'snapshot': str(snapshot)})
            before = (candidates / 'source-index.sqlite').read_bytes()
            readonly = SourceGraph.open_readonly(candidates / 'source-index.sqlite')
            try:
                with self.assertRaises(sqlite3.OperationalError):
                    readonly.db.execute('DELETE FROM objects')
            finally:
                readonly.close()
            report = compile_control_supplement(candidates, root / 'result', [9])
            self.assertEqual(report['status'], 'complete')
            self.assertEqual(len(report['controls']), 1)
            result = json.loads((root / 'result/controls/9.json').read_text())
            self.assertEqual(result['forms'][0]['id'], '9:0')
            write_json(snapshot / 'Assets/ResourcesAssets/Config/NewTable/element_formula.json', {'rows': []})
            effects = run_effects(candidates, root / 'effects', supplement_path=root / 'result')
            self.assertEqual(effects['forms'], 1)
            self.assertEqual((candidates / 'source-index.sqlite').read_bytes(), before)
            missing = compile_control_supplement(candidates, root / 'missing', [10])
            self.assertEqual(missing['status'], 'partial')
            self.assertEqual(missing['issues'][0]['code'], 'control-missing')
