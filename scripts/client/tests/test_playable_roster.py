import copy
import unittest
from client.playable_roster import compile_playable_roster


def sources():
    source = {'directory': 'native-table-data', 'build': '2302423'}
    hero = {'id': 900, 'isUsable': 1, 'name': '100', 'attackSkill': 700,
        'skillList': '2#701|3#702|4#703|203#704', 'skillSystem': '700|702|703|704|705|706'}
    rows = {'hero': [hero, {**hero, 'id': 901, 'isUsable': 0}],
        'skill': [{'id': i, 'name': str(i + 1000)} for i in range(700, 705)],
        'skill_level': [{'id': i + 100, 'skillId': i, 'level': 1, 'subSkillId': i + 2000} for i in range(700, 705)],
        'lang_hero': [{'id': 100, 'value': '来源角色'}],
        'lang_skill': [{'id': i + 1000, 'value': f'风味{i}'} for i in range(700, 705)]}
    docs = {name: {'source': copy.deepcopy(source), 'rows': values} for name, values in rows.items()}
    profile = {'id': 'cn-pc-2451868-planning', 'dataBuild': '2451868', 'mechanicsBuild': '2160028',
        'rulesetId': 'cn-pc-0.3.0.6', 'packageBuilds': {}, 'contentReuse': {'baselineDataBuild': '2302423'}}
    return docs, profile, set(range(700, 705))


class PlayableRosterTests(unittest.TestCase):
    def test_compiles_independent_native_build_without_content_reuse(self):
        docs, profile, controls = sources()
        del profile['contentReuse']
        profile.update(id='current-native', rulesetId='current-rules', dataBuild='new-build', mechanicsBuild='new-build',
            controlLookup={'policy': 'indexed-native-control-asset'})
        for document in docs.values():
            document['source']['build'] = 'new-build'
        roster = compile_playable_roster(docs, profile, controls)
        self.assertIsNone(roster['contentReuse'])
        self.assertEqual(roster['cacheDataBuild'], 'new-build')
        self.assertEqual(roster['rulesetId'], 'current-rules')
        self.assertEqual(roster['characters'][0]['actions'][0]['controlLookup'],
            {'policy': 'indexed-native-control-asset', 'legacySubSkillId': 2700})

    def test_uses_native_eligibility_and_exact_slots_even_for_nonstandard_ids(self):
        roster = compile_playable_roster(*sources())
        self.assertEqual([c['characterId'] for c in roster['characters']], [900])
        hero = roster['characters'][0]
        self.assertEqual(hero['name'], '来源角色')
        self.assertEqual([a['standardName'] for a in hero['actions']], ['普攻', '重击', '星鸣技', '星决技', '入场技'])
        self.assertEqual([a['name'] for a in hero['actions']], [f'风味{i}' for i in range(700, 705)])
        self.assertEqual(hero['secondPassive'], {'policy': 'uniformly-unwired', 'skillId': 706})
        self.assertEqual(roster['summary']['charactersWithSourceIssues'], 0)
        self.assertEqual([action['controlId'] for action in hero['actions']],list(range(700,705)))
        self.assertEqual(hero['actions'][0]['controlLookup']['legacySubSkillId'],2700)

    def test_preserves_ambiguous_owned_levels_as_a_gap_and_ignores_unrelated_duplicate_keys(self):
        docs, profile, controls = sources()
        docs['skill_level']['rows'] += [{'id': 9991, 'skillId': 123, 'level': 1}, {'id': 9992, 'skillId': 123, 'level': 1}]
        self.assertEqual(compile_playable_roster(docs, profile, controls)['summary']['inputCount'], 5)
        docs['skill_level']['rows'].append({**docs['skill_level']['rows'][0], 'id': 9993})
        hero = compile_playable_roster(docs, profile, controls)['characters'][0]
        self.assertEqual(hero['issues'][0]['kind'], 'ambiguous-input-level')
        self.assertNotIn(700, [a['skillId'] for a in hero['actions']])

    def test_rejects_mixed_table_provenance(self):
        docs, profile, controls = sources()
        docs['lang_skill']['source']['build'] = 'old-client'
        with self.assertRaisesRegex(ValueError, '同一原生'):
            compile_playable_roster(docs, profile, controls)
