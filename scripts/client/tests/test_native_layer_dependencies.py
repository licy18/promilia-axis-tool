import unittest
from client.native_layer_dependencies import collect_layer_queries,collect_layer_dependency_closure,collect_special_runtime_catalog

def node(key,element_id,fields=None):
    return {'key':key,'source':{'assetPath':key.split('|')[0],'localId':'0','type':'ConfigTBuffElementParams'},
        'data':{'fields':{'elementConfigId':element_id,**(fields or {})}}}

class NativeLayerDependenciesTest(unittest.TestCase):
    def setUp(self):
        self.formulas=[{'id':1,'nativeProgram':{'id':1,'formula':[{'elementType':1,'typeInt':-1,'customInt':-12,'targetType':1}]}}]
        self.parameters=[0]*26;self.parameters[12]=42
        self.programs=[{'controlId':100,'formIndex':0,'instructions':[{'ordinal':0,'behaviorType':'ConfigTrackGroupSelectBehaviorData',
            'fields':{'conditions':[{'x':1}],'functionParam':self.parameters}}]}]
    def test_only_follows_native_layer_parameter_operands(self):
        self.formulas.append({'id':2,'formula':[{'elementType':1,'typeInt':-19,'customInt':0,'targetType':3}]})
        self.programs[0]['instructions'][0]['fields']['conditions'].append({'x':2})
        queries=collect_layer_queries(self.programs,[],self.formulas)
        self.assertEqual([query['elementId'] for query in queries],[42])
    def test_keeps_all_current_definitions_without_inventing_live_instances(self):
        child=node('child|0',99)
        first=node('asset|0',42,{'injectElementDataList':[{'assetPath':'child','localId':'0','null':False}]})
        second=node('legacy|0',42)
        result=collect_layer_dependency_closure(self.programs,[],self.formulas,{42:[first,second]},
            {object['key']:object for object in [first,second,child]})
        self.assertEqual(set(result['addedKeys']),{'asset|0','legacy|0','child|0'})
        self.assertEqual(len(result['queries'][0]['sources']),2)
        self.assertEqual(result['issues'],[])
    def test_follows_numeric_trigger_target_conditions_including_zero_and_finish(self):
        trigger=node('trigger|0',125)
        trigger['source']['type']='ConfigTTriggerElementParams'
        for phase in ('triggerConditionList','zeroTriggerConditionList','finishTriggerConditionList'):
            trigger['data']['fields'][phase]=[{'fields':{'conditionParam1':10,'conditionParam2':111}}]
        child=node('target-marker|0',111)
        result=collect_layer_dependency_closure([], [trigger], [], {111:[child]}, {child['key']:child})
        self.assertEqual(result['addedKeys'],[child['key']])
        self.assertEqual(len(result['queries']),3)
        self.assertTrue(all(query['queryKind']=='trigger-target-element-id' for query in result['queries']))
        self.assertEqual(result['issues'],[])
        self.assertNotIn('runtimeInstances',result)
    def test_follows_buff_condition_formula_with_parent_parameters(self):
        root=node('buff|0',123,{'conditionElements':[{'fields':{'ConditionList':[{'x':10000,'y':1,'z':0}]}}],
            'functionParams':self.parameters})
        target=node('marker|0',42)
        result=collect_layer_dependency_closure([], [root], self.formulas, {42:[target]}, {target['key']:target})
        self.assertEqual(result['addedKeys'],[target['key']])
        self.assertEqual(result['queries'][0]['source'],'buff|0:conditionElements:0')
        self.assertEqual(result['issues'],[])
    def test_keeps_missing_and_undecoded_dependencies_explicit(self):
        self.formulas[0]['nativeProgram']=None;self.formulas[0]['formula']='not-decoded'
        result=collect_layer_dependency_closure(self.programs,[],self.formulas,{}, {})
        self.assertEqual(result['issues'][0]['reason'],'native-formula-missing-or-not-decoded')
        self.assertEqual(result['objects'],[])
    def test_resolves_dynamic_special_ids_from_current_table_and_enum_instead_of_inline_same_id(self):
        catalog=collect_special_runtime_catalog([{'title':'RESONANCE_ELEMENT_ID','value':'150|250'}],
            'public enum Macro.EStackElementType { public const Macro.EStackElementType Thunder = 250; public const Macro.EStackElementType Fire = 150; }')
        root=node('special|0',999,{'specialElementType':{'rawValue':9}});root['source']['type']='ConfigTSpecialElementParams'
        objects=[node(f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{id}.asset|0',id) for id in (150,250,407)]
        inline=node('Hero/legacy|0',150)
        result=collect_layer_dependency_closure([], [root], [], {150:[inline,objects[0]]},
            {o['key']:o for o in [*objects,inline]},runtime_catalog=catalog)
        self.assertEqual(result['issues'],[])
        self.assertEqual([row['elementId'] for row in result['runtimeQueries']],[150,250,407])
        self.assertNotIn(inline['key'],result['addedKeys'])
    def test_preserves_missing_runtime_catalog_and_default_uid_as_explicit_gaps(self):
        root=node('special|0',999,{'specialElementType':{'rawValue':8}});root['source']['type']='ConfigTSpecialElementParams'
        missing=collect_layer_dependency_closure([], [root], [], {}, {})
        self.assertEqual(missing['issues'][0]['reason'],'native-special-runtime-catalog-missing')
        defaults=collect_layer_dependency_closure([], [root], [], {}, {},runtime_catalog={8:{'elementIds':[150],'source':'game'}})
        self.assertEqual(defaults['issues'][0]['reason'],'native-special-runtime-default-source-missing')
