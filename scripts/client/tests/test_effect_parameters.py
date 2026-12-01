import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from client.effect_parameters import compile_parameter_overrides, resolve_effect_parameters


class ParameterTests(unittest.TestCase):
    def node(self):
        return {'elementId': 7, 'selectedParameterTemplate': {'field': '/functionParams', 'values': [12, 34, 56]}}

    def table(self, text='1#0|3#90'):
        return compile_parameter_overrides([{'elementId': 7, 'skillId': 8, 'level': 2, 'valueParam': text}], 'source.json')

    def test_one_based_zero_replaces_base_and_missing_slot_keeps_base(self):
        resolved = resolve_effect_parameters(self.node(), self.table(), 8, 2, 4)
        self.assertTrue(resolved['ready'])
        self.assertEqual(resolved['values'], [0, 34, 90, 0])
        self.assertEqual([p['kind'] for p in resolved['provenance']],
                         ['skill-level-override', 'base-template', 'skill-level-override', 'client-out-of-range-zero'])

    def test_missing_exact_level_or_skill_does_not_borrow_other_context(self):
        for skill, level in [(8, 1), (9, 2)]:
            self.assertEqual(resolve_effect_parameters(self.node(), self.table(), skill, level)['values'], [12, 34, 56])

    def test_duplicate_keys_slots_and_malformed_values_are_rejected(self):
        for value in ['1#2|1#3', '0#1', '1#no', '', '1#2147483648', '2147483648#1']:
            self.assertFalse(resolve_effect_parameters(self.node(), self.table(value), 8, 2)['ready'])
        rows = [{'elementId': 7, 'skillId': 8, 'level': 2, 'valueParam': '1#9'}] * 2
        self.assertFalse(resolve_effect_parameters(self.node(), compile_parameter_overrides(rows, 'f'), 8, 2)['ready'])

    def test_unknown_template_and_context_are_not_defaulted(self):
        self.assertFalse(resolve_effect_parameters({}, self.table(), 8, 2)['ready'])
        self.assertFalse(resolve_effect_parameters(self.node(), self.table(), 8, None)['ready'])
        changed = self.node()
        changed['conflictingDeclarations'] = ['a', 'b']
        self.assertFalse(resolve_effect_parameters(changed, self.table(), 8, 2)['ready'])
