import copy
import unittest
from client.hero_action_program import compile_action_programs


class HeroActionProgramTest(unittest.TestCase):
    def setUp(self):
        self.fields = {'startFrame': 43, 'frameCount': 1, 'elementIdDatas': [
            {'assetPath': 'damage', 'localId': '0'}], 'toOwnElementDatas': [
            {'assetPath': 'resource', 'localId': '0'}], 'elementIds': []}
        occurrence = {'sourceKey': 'behavior|7', 'type': 'ConfigInjectToTargetBehaviorV2Data',
            'startFrame': 43, 'endFrame': 44, 'eventFrame': [], 'formIndices': [0, 2],
            'trackMuted': False, 'trackOccurrence': 1, 'lineOrdinal': 0, 'behaviorOrdinal': 0}
        self.bundle = {'kind': 'cn-hero-intake-bundle', 'build': '2160028', 'ownerKey': 'hero:101010',
            'controls': [{'skillId': 10101010, 'rootOccurrences': [occurrence]}]}
        self.nodes = [{'key': 'behavior|7', 'data': {'fields': self.fields}},
            {'key': 'damage|0', 'source': {'type': 'ConfigTDamageElementParams'},
             'data': {'fields': {'elementConfigId': 4}}},
            {'key': 'resource|0', 'source': {'type': 'ConfigTLayerControlElementParams'},
             'data': {'fields': {'elementConfigId': 189}}}]

    def test_v2_retains_own_resource_and_forms_without_guessing_hits(self):
        before = copy.deepcopy((self.bundle, self.nodes))
        result = compile_action_programs(self.bundle, self.nodes)
        self.assertEqual([p['formIndex'] for p in result['programs']], [0, 2])
        instruction = result['programs'][0]['instructions'][0]
        self.assertEqual(instruction['targetElements'][0]['elementId'], 4)
        self.assertEqual(instruction['ownElements'][0]['elementId'], 189)
        self.assertFalse(result['runtimeReady'])
        self.assertNotIn('hitCount', instruction)
        self.assertEqual((self.bundle, self.nodes), before)

    def test_muted_tracks_and_source_identity(self):
        self.bundle['controls'][0]['rootOccurrences'][0]['trackMuted'] = True
        self.assertEqual(compile_action_programs(self.bundle, self.nodes)['summary']['instructionCount'], 0)
        with self.assertRaisesRegex(ValueError, 'duplicate compound'):
            compile_action_programs(self.bundle, self.nodes + [self.nodes[0]])

    def test_missing_resource_is_explicit_and_missing_field_is_not_empty(self):
        result = compile_action_programs(self.bundle, self.nodes[:-1])
        self.assertFalse(result['programs'][0]['instructions'][0]['ownElements'][0]['resolved'])
        del self.fields['toOwnElementDatas']
        with self.assertRaisesRegex(ValueError, 'missing injection field'):
            compile_action_programs(self.bundle, self.nodes)

    def test_rejects_mismatched_window_and_preserves_duplicate_reference_order(self):
        self.fields['elementIdDatas'] *= 2
        result = compile_action_programs(self.bundle, self.nodes)
        self.assertEqual(len(result['programs'][0]['instructions'][0]['targetElements']), 2)
        self.fields['frameCount'] = 2
        with self.assertRaisesRegex(ValueError, 'window mismatch'):
            compile_action_programs(self.bundle, self.nodes)
