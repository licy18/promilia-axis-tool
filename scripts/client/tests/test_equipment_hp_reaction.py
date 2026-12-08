import copy,importlib.util,json,unittest
from pathlib import Path

root=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('equipment_effects',root/'scripts/client-equipment-effects.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


class ActorHpReactionTest(unittest.TestCase):
    def setUp(self):
        self.source=json.loads((root/'fixtures/client-intake/cn-grade-1005-reaction-2160028.json').read_text(encoding='utf8'))
        self.programs={p['id']:p for p in self.source['formulaPrograms']}

    def test_binds_hp_and_external_layer_conditions_and_both_effects(self):
        r=module.compile_actor_hp_reaction(self.source['objects'],self.programs)
        self.assertEqual([p['id'] for p in r['conditions']],[211,1013])
        self.assertEqual((r['conditionParameters'][23],r['conditionParameters'][25]),(199999156,2000))
        self.assertEqual((r['shield']['capacityFormula']['id'],r['shield']['durationFormula']['id']),(108,12))
        self.assertEqual(r['shield']['parameters'][1],-1)
        self.assertEqual(r['marker']['durationMs'],19500)

    def test_does_not_admit_missing_program_or_team_shield_semantics(self):
        programs=copy.deepcopy(self.programs);programs.pop(1013)
        self.assertIsNone(module.compile_actor_hp_reaction(self.source['objects'],programs))
        objects=copy.deepcopy(self.source['objects'])
        next(o for o in objects if o['source']['type']=='ConfigTShieldElementParams')['data']['fields']['teamShield']=True
        self.assertIsNone(module.compile_actor_hp_reaction(objects,self.programs))


if __name__=='__main__':unittest.main()
