import copy
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('all_character_grades', ROOT / 'scripts/client-all-character-grades.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class HeroGradeSourcesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tables = json.loads((ROOT / 'src/data/cnCharacterCultivationCatalog.json').read_text(encoding='utf-8'))['tables']

    def test_current_grade_list_is_not_accumulated_again(self):
        stages = module.stages_for(101003, self.tables)
        self.assertEqual(stages[1]['initialElementIds'], [101003214])
        self.assertEqual(stages[3]['initialElementIds'], [101003214])
        self.assertEqual(stages[4]['initialElementIds'], [101003214, 101003211])
        self.assertEqual(stages[6]['initialElementIds'], [101003214, 101003211, 101003226])

    def test_keeps_real_cold_and_ruby_skill_switch_levels(self):
        cold = module.stages_for(101003, self.tables)
        ruby = module.stages_for(103002, self.tables)
        self.assertEqual(cold[1]['skillReplacements'], [])
        self.assertEqual(cold[2]['skillReplacements'], [{'sourceSkillId': 10100312, 'targetSkillId': 10100343}])
        self.assertEqual(ruby[3]['skillReplacements'], [])
        self.assertEqual(ruby[4]['skillReplacements'], [{'sourceSkillId': 10300212, 'targetSkillId': 10300243}])

    def test_misa_has_no_declared_initial_elements_or_skill_switch(self):
        self.assertTrue(all(not stage['initialElementIds'] and not stage['skillReplacements']
                            for stage in module.stages_for(107002, self.tables)))

    def test_rejects_ambiguous_grade_rows_and_foreign_effect_definitions(self):
        tables = copy.deepcopy(self.tables)
        row = next(row for row in tables['hero_grade'] if row['heroId'] == 101003 and row['grade'] == 1)
        tables['hero_grade'].append(row)
        with self.assertRaises(ValueError):
            module.stages_for(101003, tables)
        tables = copy.deepcopy(self.tables)
        effect = next(row for row in tables['hero_grade_effect'] if row['id'] == 10100301)
        effect['heroId'] = 103002
        with self.assertRaises(ValueError):
            module.stages_for(101003, tables)

    def test_keeps_values_while_allowing_fewer_nested_decoder_diagnostics(self):
        previous = {'baseEffectParams': [{'fields': {'enabled': True, 'x': 4}, 'issues': [{'field': 'old'}]}]}
        current = {'baseEffectParams': [{'fields': {'enabled': True, 'x': 4, 'new': 2}, 'issues': []}]}
        self.assertTrue(module.preserves_decoded_values(previous, current))
        current['baseEffectParams'][0]['fields']['x'] = 5
        self.assertFalse(module.preserves_decoded_values(previous, current))
        current['baseEffectParams'][0]['fields']['x'] = 4
        current['baseEffectParams'][0]['fields']['enabled'] = 1
        self.assertFalse(module.preserves_decoded_values(previous, current))


if __name__ == '__main__':
    unittest.main()
