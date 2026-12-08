import copy
import importlib.util
import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from client.hero_bundle import collect_native_program_element_keys
spec=importlib.util.spec_from_file_location('program_element_cache',Path('scripts/client-all-character-runtime-data.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


class ProgramElementDependenciesTest(unittest.TestCase):
    def node(self,path,local,kind,fields):
        return {'key':path+'|'+local,'source':{'assetPath':path,'localId':local,'type':kind},'data':{'fields':fields}}

    def fixture(self):
        behavior=self.node('program', '7','ConfigSpecialStateBehaviorData',{'specialStateType':{'rawValue':2},'intParam':42})
        child=self.node('element-child','9','ConfigTChangePropertyElementParams',{'elementConfigId':43})
        root=self.node('Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_42.asset','0','ConfigTBuffElementParams',
                       {'elementConfigId':42,'child':{'assetPath':'element-child','localId':'9','null':False}})
        return behavior,root,child

    def test_default_root_resolves_its_uid_descendants_and_not_a_bundled_alias(self):
        behavior,root,child=self.fixture()
        alias=self.node('bundled-hero','44','ConfigTBuffElementParams',{'elementConfigId':42})
        registry={n['key']:n for n in (behavior,root,child,alias)}
        keys,refs=collect_native_program_element_keys({behavior['key']},registry)
        self.assertEqual(keys,{behavior['key'],root['key'],child['key']})
        self.assertEqual(refs,[{'sourceKey':behavior['key'],'elementId':42,'targetKey':root['key'],'resolved':True}])

    def test_a_bundled_alias_does_not_fill_a_missing_native_default_root(self):
        behavior,root,_=self.fixture()
        alias=self.node('bundled-hero','44','ConfigTBuffElementParams',{'elementConfigId':42})
        keys,refs=collect_native_program_element_keys({behavior['key']},{n['key']:n for n in (behavior,alias)})
        self.assertIn(root['key'],keys);self.assertFalse(refs[0]['resolved'])

    def test_incremental_completion_is_idempotent_and_preserves_every_other_field(self):
        behavior,root,child=self.fixture();payload={'sourceSnapshotId':'current','programs':{'same':True},'objects':[behavior]}
        before=copy.deepcopy(payload);first=module.complete_program_element_sources(payload,[root,child])
        self.assertEqual(set(first['added']),{root['key'],child['key']})
        self.assertEqual({**payload,'objects':payload['objects'][:1]},before)
        after=copy.deepcopy(payload);self.assertEqual(module.complete_program_element_sources(payload,[root,child])['added'],[])
        self.assertEqual(payload,after)

    def test_missing_dependency_or_conflicting_identity_never_partially_mutates_the_cache(self):
        behavior,root,child=self.fixture();payload={'objects':[behavior]};before=copy.deepcopy(payload)
        with self.assertRaisesRegex(ValueError,'闭包缺少'):module.complete_program_element_sources(payload,[root])
        self.assertEqual(payload,before)
        bad=copy.deepcopy(root);bad['data']['fields']['elementConfigId']=99
        with self.assertRaisesRegex(ValueError,'identity conflicts'):collect_native_program_element_keys({behavior['key']},{n['key']:n for n in (behavior,bad,child)})

    def test_numeric_injection_formula_loads_a_grade_definition_without_initializing_it(self):
        behavior,root,child=self.fixture();params=[0]*26;params[9]=206
        root['data']['fields']['formulaParams']={'fields':{'function_1':1,'formulaParamValues':params}}
        marker=self.node('grade-marker','0','ConfigTBuffElementParams',{'elementConfigId':206})
        payload={'objects':[behavior],'gradeSource':{'objects':[marker],'stages':[{'initialElementIds':[]}]},
                 'formulas':[{'id':1,'formula':[{'elementType':1,'typeInt':-1,'customInt':-9,'targetType':1}]}]}
        before=copy.deepcopy(payload);summary=module.complete_program_element_sources(payload,[root,child])
        self.assertIn(marker['key'],summary['added']);self.assertEqual(summary['layerQueries'][0]['elementId'],206)
        self.assertEqual(payload['gradeSource'],before['gradeSource'])
        missing=copy.deepcopy(before);missing['gradeSource']['objects']=[];unchanged=copy.deepcopy(missing)
        with self.assertRaisesRegex(ValueError,'公式依赖'):module.complete_program_element_sources(missing,[root,child])
        self.assertEqual(missing,unchanged)
