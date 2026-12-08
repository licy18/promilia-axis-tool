import copy,importlib.util,json,unittest
from pathlib import Path

root=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('equipment_effects',root/'scripts/client-equipment-effects.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


class EquipmentBranchTest(unittest.TestCase):
    def test_nested_listener_is_not_a_second_control_root(self):
        source=json.loads((root/'fixtures/client-intake/cn-grade-1011-branches-2160028.json').read_text(encoding='utf8'))
        branches=module.describe_branches(source['objects'],{},source['injectedSources'])
        parent,child=branches
        self.assertTrue(parent['injectedByControl'])
        self.assertFalse(child['injectedByControl'])
        self.assertEqual(parent['parentTriggerEdges'],[])
        self.assertEqual(child['parentTriggerEdges'],[{'source':parent['source'],'phase':'triggerEffectList','effectOrdinal':0}])
        self.assertEqual((parent['intervalMs'],parent['triggerParam2']),(17,1000))
        self.assertEqual((child['registrationTargetType'],child['eventType'],child['durationMs']),(17,27,1100))
        self.assertTrue(child['deleteChildrenOnReset'])
        self.assertEqual(child['effects'][0]['durationMs'],24000)
        self.assertIn('temporary-trigger-expiry-and-unregister',child['pendingCapabilities'])
        compiled=module.compile_effects({'build':'2160028','sets':[{'setId':None,'skillId':source['skillId'],'objects':source['objects']}]})['sets'][0]
        self.assertTrue(compiled['supported'])
        self.assertEqual(compiled['rules'][0]['effects'][0]['kind'],'enemy-break-listener')
        self.assertTrue(compiled['rules'][1]['temporaryListener'])
        self.assertFalse(compiled['rules'][1]['effects'][0]['clearOnOwnerDeath'])
        source['objects'][1]['data']['fields']['triggerTargetType']['rawValue']=0
        self.assertIsNone(module.compile_enemy_break_listener(source['objects']))

    def test_parent_edges_use_compound_identity_and_keep_finish_phase(self):
        source=json.loads((root/'fixtures/client-intake/cn-grade-1011-branches-2160028.json').read_text(encoding='utf8'))
        objects=copy.deepcopy(source['objects'])
        parent=objects[0]['data']['fields']
        parent['finishEffectList']=parent.pop('triggerEffectList');parent['triggerEffectList']=[]
        impostor=copy.deepcopy(objects[1]);impostor['source']['assetPath']='synthetic/same-id-different-asset'
        objects.append(impostor)
        branches=module.describe_branches(objects,{},source['injectedSources'])
        self.assertEqual(branches[1]['parentTriggerEdges'][0]['phase'],'finishEffectList')
        self.assertEqual(branches[2]['parentTriggerEdges'],[])
        self.assertFalse(branches[2]['injectedByControl'])
        self.assertIsNone(module.describe_branches(objects,{})[0]['injectedByControl'])
        with self.assertRaisesRegex(ValueError,'duplicate-compound'):
            module.describe_branches(objects+[objects[0]],{})

    def setUp(self):
        self.source=json.loads((root/'fixtures/client-intake/cn-grade-1024-branches-2160028.json').read_text(encoding='utf8'))

    def test_preserves_both_native_branches_and_does_not_confuse_event_counter_with_timer_frequency(self):
        branches=module.describe_branches(self.source['objects'],{p['id']:p for p in self.source['formulaPrograms']})
        event,timer=branches
        self.assertEqual((event['elementId'],event['triggerKind'],event['eventCounter'],event['timerFrequency']),(199999176,'event',9999,0))
        self.assertEqual((timer['elementId'],timer['triggerKind'],timer['eventCounter'],timer['timerFrequency']),(199999178,'timer',-1,0))
        self.assertEqual(timer['effects'][0]['combineType'],5)
        self.assertEqual(timer['effects'][0]['combineAdmission'],'block-existing-instance')

    def test_resolves_the_formula_parameter_indirection_without_guessing_entity_runtime(self):
        branches=module.describe_branches(self.source['objects'],{p['id']:p for p in self.source['formulaPrograms']})
        condition=branches[1]['conditions'][0]
        self.assertEqual(condition['nativeFormula']['id'],1007)
        self.assertEqual(condition['formulaParameters'][10],3)
        operand=condition['entityOperands'][0]
        self.assertEqual((operand['typeInt'],operand['customInt'],operand['parameterIndex'],operand['resolvedCustomInt']),(-1,-9,9,199999177))
        self.assertIn('native-formula-condition-entity-binding',branches[1]['pendingCapabilities'])
        compiled=module.compile_effects({'build':'2160028','sets':[{'setId':None,'skillId':19991011,'objects':self.source['objects']}]})
        self.assertFalse(compiled['sets'][0]['supported'])

    def test_native_block_leaf_compiles_in_an_isolated_supported_event_harness(self):
        # Isolate the real leaf under a supported event to test its compiler;
        # this does not admit the original two-branch skill.
        objects=copy.deepcopy(self.source['objects'])
        trigger=next(o for o in objects if o['data']['fields']['elementConfigId']==199999176)
        child=next(o for o in objects if o['data']['fields']['elementConfigId']==199999179)
        fields=trigger['data']['fields'];fields['triggerCounter']=-1
        fields['triggerEffectList'][0]['fields']['targetElementUID']={**child['source'],'null':False}
        result=module.compile_effects({'build':'2160028','sets':[{'setId':None,'skillId':19991011,'objects':[trigger,child]}]})
        self.assertTrue(result['sets'][0]['supported'])
        effect=result['sets'][0]['rules'][0]['effects'][0]
        self.assertEqual((effect['elementId'],effect['stackMode'],effect['durationMs'],effect['maxStacks']),(199999179,'block',15000,1))

    def test_complete_source_requires_the_native_condition_program_and_keeps_both_rules(self):
        result=module.compile_effects({'build':'2160028','formulaPrograms':{p['id']:p for p in self.source['formulaPrograms']},
            'sets':[{'setId':None,'skillId':19991011,'objects':self.source['objects']}]})['sets'][0]
        self.assertTrue(result['supported'])
        self.assertEqual(len(result['rules']),2)
        self.assertEqual(result['rules'][0]['counterLimit'],9999)
        self.assertEqual(result['rules'][1]['timerIntervalMs'],1000)
        self.assertTrue(result['rules'][1]['timerFirstFrame'])
        self.assertEqual(result['rules'][1]['cooldownMs'],0)
        condition=result['rules'][1]['conditions'][0]
        self.assertEqual(condition['layerQueries']['9']['assetPath'],'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_199999177.asset')

    def test_rejects_negative_loop_interval_without_confusing_it_with_zero_cooldown(self):
        objects=copy.deepcopy(self.source['objects'])
        next(o for o in objects if o['data']['fields']['elementConfigId']==199999178)['data']['fields']['triggerParam2']=-1
        result=module.compile_effects({'build':'2160028','formulaPrograms':{p['id']:p for p in self.source['formulaPrograms']},
            'sets':[{'setId':None,'skillId':19991011,'objects':objects}]})['sets'][0]
        self.assertFalse(result['supported'])
        self.assertIn('negative-timer-interval',[i['reason'] for i in result['issues']])


if __name__=='__main__':unittest.main()
