import copy,unittest
from client.hero_bundle import collect_skill_origins,compile_hero_bundle,bind_damage_levels,bind_effective_damage_levels,bind_occurrence_forms,supplement_vectors,bind_hero_unit,attach_projectile_damage


class HeroBundleTest(unittest.TestCase):
    def test_grade_replacement_keeps_both_skill_ids_and_the_activation_source(self):
        self.tables['hero_grade_effect'][0]['switchSkill']='100#104|101#105'
        origins=collect_skill_origins(self.owner,self.tables,7)
        self.assertEqual(origins[104][0]['sourceSkillId'],100)
        self.assertEqual(origins[104][0]['targetSkillId'],104)
        self.assertEqual(origins[104][0]['gradeRow']['grade'],6)
        self.assertFalse(origins[104][0]['activationReady'])
        self.assertEqual(origins[105][0]['sourceSkillId'],101)
        self.tables['hero_grade_effect'][0]['switchSkill']='100#104#105'
        with self.assertRaisesRegex(ValueError,'replacement mapping'):
            collect_skill_origins(self.owner,self.tables,7)
    def test_projectile_damage_keeps_conditions_and_handles_bullet_cycles(self):
        source={'assetPath':'damage','localId':'0','type':'ConfigTDamageElementParams'}
        node={'source':source,'data':{'fields':{'elementConfigId':3,'formulaParams':{'fields':{'function_1':1,'function_2':2,'formulaParamValues':[800]}}}}}
        graph={'build':'2160028','ownerKey':'hero:7','seeds':{'10':['emitter|0']},'elementSources':[node],
            'bullets':[{'bulletId':10,'source':{'assetPath':'bullet','localId':'0'},'referencedBulletIds':[10],
                'branches':[{'index':0,'conditions':[{'conditionType':{'rawValue':12}}],'conditionMode':0,
                    'actions':[{'ordinal':0,'delay':0,'maxCount':-1,'elements':[{'status':'unique','sources':[source]}]}]}]}]}
        controls=[{'rootOccurrences':[{'sourceKey':'emitter|0'}],'damageLeaves':[]}]
        attach_projectile_damage(controls,graph,'hero:7')
        leaf=controls[0]['damageLeaves'][0]
        self.assertEqual(leaf['formulaParameters'],[800]);self.assertEqual(leaf['projectileOrigins'][0]['conditions'][0]['conditionType']['rawValue'],12)
        self.assertFalse(leaf['runtimeReady'])
        with self.assertRaisesRegex(ValueError,'owner/build'):attach_projectile_damage(controls,graph,'hero:8')
    def test_parent_level_expansion_keeps_child_override_namespace_and_source_row(self):
        skills=[{'skillId':2,'levels':[{'controlId':20,'sourceRow':{'level':1}}]}]
        tables={'skill':[{'id':2,'parentSkill':1}], 'skill_level':[{'skillId':1,'level':12}]}
        controls={20:{'skillId':20,'damageLeaves':[{'sourceKey':'a|0','elementId':3,'formulaIds':[2],'formulaParameters':[1000]}]}}
        overrides=[{'id':9,'elementId':3,'skillId':2,'level':12,'valueParam':'1#4200'},
            {'id':10,'elementId':3,'skillId':1,'level':12,'valueParam':'1#9999'}]
        bind_effective_damage_levels(skills,tables,controls,overrides)
        self.assertEqual(skills[0]['effectiveDamageLevels'][1]['bindings'][0]['formulaParameters'],[4200])
        self.assertEqual(skills[0]['levels'][0]['sourceRow']['level'],1)
        self.assertTrue(skills[0]['levelResolution']['requiresOwnedSkillState'])
    def test_unit_identity_does_not_confuse_hero_id_with_unit_or_collider_id(self):
        unit={'id':104018,'colliderId':32,'beHitSpace':1.5}
        result=bind_hero_unit({'id':101010,'unitId':104018},[unit],[{'id':32,'colliderList':'native-raw'}])
        self.assertEqual(result['unit']['beHitSpace'],1.5)
        self.assertEqual(result['collider']['id'],32)
        self.assertFalse(result['colliderRuntimeReady'])
        with self.assertRaisesRegex(ValueError,'collider'):bind_hero_unit({'unitId':104018},[unit],[])
        with self.assertRaisesRegex(ValueError,'ambiguous'):bind_hero_unit({'unitId':104018},[unit,unit],[{'id':32}])
    def test_runtime_collider_uses_unit_identity_and_keeps_raw_native_row(self):
        unit={'id':104018,'colliderId':32}
        row={'id':104018,'colliderList':'0|0.05|0.4|1.7'}
        result=bind_hero_unit({'id':101010,'unitId':104018},[unit],[{'id':32}],
            [{'id':101010,'colliderList':'wrong'},row])
        self.assertEqual(result['runtimeCollider'],row)
        self.assertIsNot(result['runtimeCollider'],row)
        self.assertFalse(result['colliderRuntimeReady'])
        self.assertIn('movement-and-collision-response',result['pending'])
    def test_runtime_collider_missing_or_duplicate_is_not_a_default_capsule(self):
        unit={'id':104018,'colliderId':32}
        for rows in ([],[{'id':104018},{'id':104018}]):
            with self.assertRaisesRegex(ValueError,'runtime collider missing or ambiguous'):
                bind_hero_unit({'unitId':104018},[unit],[{'id':32}],rows)
    def setUp(self):
        self.owner={'kind':'cn-native-owner-source-contract','build':'2160028','rulesetId':'cn-pc-0.3.0.6',
            'ownerKey':'hero:7','name':'synthetic','entries':[{'skillId':100,'scope':'input-candidate','field':'attackSkill','source':{'row':1}}]}
        self.tables={'hero':[{'id':7}],
            'skill':[{'id':skill,'skillType':1} for skill in range(100,104)],
            'hero_rank':[{'id':1,'heroId':7,'skill':'101','rank':1}],
            'hero_grade':[{'id':2,'heroId':7,'mainSkill':'42','grade':6}],
            'hero_grade_effect':[{'id':42,'heroId':7,'gradeSkill':'102','switchSkill':''}],
            'hero_break':[{'id':7,'breakSkillList':'1#103'}],
            'skill_level':[{'id':i,'skillId':skill,'level':1,'subSkillId':200} for i,skill in enumerate(range(100,104))]}
        self.texts={'build':'2160028','rows':[{'rowId':i,'skillId':skill,'level':1,'text':str(skill)} for i,skill in enumerate(range(100,104))]}
        self.controls=[{'skillId':skill,'rootOccurrences':[],'damageLeaves':[{'sourceKey':'asset|0'}]} for skill in [100,101,102,103,200]]

    def compile(self):
        return compile_hero_bundle(self.owner,{'build':'2160028','tables':self.tables},self.texts,self.controls)

    def test_expands_cultivation_without_treating_grade_effect_row_id_as_skill(self):
        origins=collect_skill_origins(self.owner,self.tables,7)
        self.assertEqual(set(origins),{100,101,102,103})
        self.assertFalse(origins[102][0]['activationReady'])
        result=self.compile()
        self.assertEqual(result['summary']['expandedSkillCount'],4)
        self.assertEqual(result['summary']['controlCount'],4)
        self.assertEqual(result['summary']['reachableDamageSourceCount'],1)
        self.assertEqual(result['summary']['executableActionCount'],0)
        self.assertFalse(result['runtimeReady'])

    def test_active_control_uses_native_skill_id_and_retains_legacy_column_without_fallback(self):
        result=self.compile()
        self.assertEqual([control['skillId'] for control in result['controls']],[100,101,102,103])
        level=result['skills'][0]['levels'][0]
        self.assertEqual(level['controlId'],100)
        self.assertEqual(level['sourceRow']['subSkillId'],200)
        self.assertEqual(level['controlLookup']['lookupSkillId'],100)
        self.controls=[control for control in self.controls if control['skillId']!=100]
        result=self.compile()
        self.assertIn({'kind':'missing-control','skillId':100,'level':1,'controlId':100},result['issues'])

    def test_type_two_passive_uses_its_own_control_and_keeps_legacy_subskill_only_as_provenance(self):
        self.tables['skill'][0]['skillType']=2
        result=self.compile()
        skill=result['skills'][0]
        self.assertEqual(skill['programKind'],'native-control')
        self.assertEqual(skill['levels'][0]['controlId'],100)
        self.assertEqual(skill['levels'][0]['controlLookup']['lookupSkillId'],100)
        self.assertEqual(skill['levels'][0]['controlLookup']['legacySubSkillId'],200)
        self.assertNotIn(200,[control['skillId'] for control in result['controls']])
        self.assertIn(100,[control['skillId'] for control in result['controls']])
        self.controls=[control for control in self.controls if control['skillId']!=100]
        missing=self.compile()
        self.assertIn({'kind':'missing-control','skillId':100,'level':1,'controlId':100},missing['issues'])

    def test_text_join_checks_row_skill_and_level(self):
        self.texts['rows'][0]['skillId']=999
        result=self.compile()
        self.assertIsNone(result['skills'][0]['levels'][0]['text'])
        self.assertEqual(result['issues'][0]['kind'],'missing-text')

    def test_rejects_mixed_build_duplicate_text_and_cross_hero_grade_reference(self):
        self.texts['build']='1938420'
        with self.assertRaisesRegex(ValueError,'current CN'):self.compile()
        self.texts['build']='2160028';self.texts['rows'].append(copy.deepcopy(self.texts['rows'][0]))
        with self.assertRaisesRegex(ValueError,'duplicate skill text'):self.compile()
        self.texts['rows'].pop();self.tables['hero_grade_effect'][0]['heroId']=8
        with self.assertRaisesRegex(ValueError,'mismatched-grade'):self.compile()

    def test_missing_control_is_preserved_as_gap(self):
        self.controls=[]
        result=self.compile()
        self.assertEqual(len(result['issues']),4)
        self.assertTrue(all(i['kind']=='missing-control' for i in result['issues']))
        self.assertEqual(result['summary']['controlCount'],0)

    def test_damage_override_is_one_based_and_skill_level_scoped(self):
        control={'damageLeaves':[{'sourceKey':'a|0','elementId':3,'formulaIds':[2],'formulaParameters':[1000,800,0]}]}
        rows=[{'id':9,'elementId':3,'skillId':100,'level':1,'valueParam':'1#2000'},
            {'id':10,'elementId':3,'skillId':101,'level':1,'valueParam':'1#9999'}]
        self.assertEqual(bind_damage_levels(control,100,1,rows)[0]['formulaParameters'],[2000,800,0])
        self.assertEqual(control['damageLeaves'][0]['formulaParameters'],[1000,800,0])
        control['damageLeaves'].append({**control['damageLeaves'][0],'sourceKey':'b|0'})
        with self.assertRaisesRegex(ValueError,'ambiguous'):bind_damage_levels(control,100,1,rows)

    def test_forms_are_bound_by_compound_track_reference(self):
        ref={'assetPath':'a','localId':'0'}
        native={'data':{'skillPlayers':[{'skillTrackDatas':[ref]}, {'skillTrackDatas':[{'assetPath':'b','localId':'0'}]}]},
            'tracks':[{'reference':ref,'data':{'sourcePointer':9,'mute':False,'behaviorlineControl':[
                {'behaviorList':[{'assetPath':'effect','localId':'2'}],'trackGroupIndex':0,'trackNameVS':'source label'}]}}]}
        occurrence={'trackOccurrence':0,'trackPointer':9,'lineOrdinal':0,'behaviorOrdinal':0,'sourceKey':'effect|2'}
        self.assertEqual(bind_occurrence_forms(native,[occurrence])[0]['formIndices'],[0])
        occurrence['sourceKey']='wrong|2'
        with self.assertRaisesRegex(ValueError,'source mismatch'):bind_occurrence_forms(native,[occurrence])

    def test_vector_supplement_retains_existing_fields_and_rejects_conflicting_values(self):
        class Reader:
            schema={'Frame':{'size':{'offset':12,'sourcePattern':'hidden-return-vector3-ret-bounded'}}}
            def field(self,address,field,ancestors):
                if address!=112:raise ValueError('wrong source offset')
                return {'x':3,'y':1.5,'z':4}
        node={'sourceType':'Frame','sourcePointer':100,'fields':{'frame':4},
            'issues':[{'field':'size','code':'getter-offset-unresolved'},{'field':'other','code':'pending'}]}
        self.assertEqual(supplement_vectors(node,Reader()),1)
        self.assertEqual(node['fields'],{'frame':4,'size':{'x':3,'y':1.5,'z':4}})
        self.assertEqual(node['issues'],[{'field':'other','code':'pending'}])
        self.assertEqual(supplement_vectors(node,Reader()),0)
        node['fields']['size']['x']=99
        with self.assertRaisesRegex(ValueError,'changes existing'):supplement_vectors(node,Reader())


if __name__=='__main__':unittest.main()
