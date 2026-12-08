import json,struct,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from client.azur_objects import AzurObjects
from client.native_fields import NativeFields


class NativeFieldsTest(unittest.TestCase):
    def test_declared_int64_enum_preserves_actual_entity_masks_and_json_precision(self):
        for value in (-1,0x20000007ED17ED4E,-2**63,2**63-1):
            reader=self.reader(struct.pack('<q',value),{})
            reader.enums.add('EEntityTypeFilter');reader.readers['Int64EnumTypes']=['EEntityTypeFilter']
            result=reader.field(4120,{'type':'EEntityTypeFilter','readerRva':4},())
            self.assertEqual(result,{'enumType':'EEntityTypeFilter','rawValue':str(value)})
            self.assertEqual(json.loads(json.dumps(result))['rawValue'],str(value))
        reader.graph.data=struct.pack('<i',-1)
        with self.assertRaisesRegex(ValueError,'exceeds'):
            reader.field(4120,{'type':'EEntityTypeFilter','readerRva':4},())

    def test_int64_enum_still_requires_type_and_actual_getter_contract(self):
        reader=self.reader(struct.pack('<q',-1),{})
        with self.assertRaisesRegex(ValueError,'enum-reader-mismatch'):
            reader.field(4120,{'type':'Mode','readerRva':4},())
        reader.enums.add('EEntityTypeFilter');reader.readers['Int64EnumTypes']=['EEntityTypeFilter']
        with self.assertRaisesRegex(ValueError,'enum-reader-mismatch'):
            reader.field(4120,{'type':'EEntityTypeFilter','readerRva':7},())

    def test_targeted_wide_enum_supplement_preserves_unrelated_fields_and_issues(self):
        from client.hero_bundle import supplement_vectors
        reader=self.reader(struct.pack('<q3i',0x20000007ED17ED4E,1,2,3),{})
        reader.enums.add('EEntityTypeFilter');reader.readers['Int64EnumTypes']=['EEntityTypeFilter']
        reader.readers['Vector3IntSize']=12
        reader.schema={'N':{'mask':{'type':'EEntityTypeFilter','offset':0,'readerRva':4},
                            'positions':{'type':'Vector3Int','offset':8,'sourcePattern':'hidden-return-vector3-ret-bounded'}}}
        unrelated={'field':'positions','code':'vector-reader-mismatch'}
        node={'sourceType':'N','sourcePointer':4120,'fields':{'keep':17},
              'issues':[{'field':'mask','code':'enum-reader-mismatch'},unrelated]}
        self.assertEqual(supplement_vectors(node,reader,only_field_types={'EEntityTypeFilter'}),1)
        self.assertEqual(node['fields'],{'keep':17,'mask':{'enumType':'EEntityTypeFilter','rawValue':str(0x20000007ED17ED4E)}})
        self.assertEqual(node['issues'],[unrelated])

    def test_int32_enum_arrays_require_a_declared_layout_and_array_getter(self):
        data=struct.pack('<II3i',4124,3,0,-1,203)
        reader=self.reader(data,{})
        reader.enums.add('ESkillSlotType')
        field={'type':'ConfigArray<ESkillSlotType>','readerRva':6}
        with self.assertRaisesRegex(ValueError,'array-element-type-unresolved'):
            reader.field(4120,field,())
        reader.readers['Int32EnumArrayTypes']=['ESkillSlotType']
        self.assertEqual(reader.field(4120,field,()),[
            {'enumType':'ESkillSlotType','rawValue':0},
            {'enumType':'ESkillSlotType','rawValue':-1},
            {'enumType':'ESkillSlotType','rawValue':203}])
        from client.hero_bundle import supplement_vectors
        reader.schema={'Effect':{'slots':{**field,'offset':0}}}
        node={'sourceType':'Effect','sourcePointer':4120,'fields':{},'issues':[{'field':'slots','code':'array-element-type-unresolved'}]}
        self.assertEqual(supplement_vectors(node,reader),1)
        self.assertEqual([slot['rawValue'] for slot in node['fields']['slots']],[0,-1,203])
        self.assertEqual(node['issues'],[])
        with self.assertRaisesRegex(ValueError,'array-reader-mismatch'):
            reader.field(4120,{**field,'readerRva':1},())

    def test_fixed_vector_array_requires_known_stride_and_preserves_native_q16(self):
        values=(12*65536,-3*65536,9007199254740993,-9223372036854775808,0,9223372036854775807)
        reader=self.reader(struct.pack('<II6q',4124,2,*values),{})
        field={'type':'ConfigArray<MyVector3>','readerRva':6}
        with self.assertRaisesRegex(ValueError,'array-element-type-unresolved'):reader.field(4120,field,())
        reader.readers['MyVector3Size']=24
        result=reader.field(4120,field,())
        self.assertEqual([int(row[axis]['_serializedValue']) for row in result for axis in ('x','y','z')],list(values))
        self.assertTrue(all(row[axis]['fractionalBits']==16 for row in result for axis in ('x','y','z')))
        from client.hero_bundle import supplement_vectors
        reader.schema={'Summon':{'points':{**field,'offset':0}}}
        node={'sourceType':'Summon','sourcePointer':4120,'fields':{},'issues':[{'field':'points','code':'array-element-type-unresolved'}]}
        self.assertEqual(supplement_vectors(node,reader),1);self.assertEqual(node['issues'],[])
        self.assertEqual(supplement_vectors(node,reader),0)
        reader.graph.data=struct.pack('<II3q',4124,2,*values[:3])
        with self.assertRaisesRegex(ValueError,'exceeds'):reader.field(4120,field,())

    def test_vector3int_array_preserves_signed_values_and_requires_known_stride(self):
        field={'type':'ConfigArray<Vector3Int>','readerRva':6}
        reader=self.reader(struct.pack('<II6i',4124,2,-2147483648,101010129,4,2147483647,0,-1),{})
        with self.assertRaisesRegex(ValueError,'array-element-type-unresolved'):
            reader.field(4120,field,())
        reader.readers['Vector3IntSize']=12
        self.assertEqual(reader.field(4120,field,()),[{'x':-2147483648,'y':101010129,'z':4},{'x':2147483647,'y':0,'z':-1}])
        from client.hero_bundle import supplement_vectors
        reader.schema={'ConfigTrackGroupSelectBehaviorData':{'conditions':{**field,'offset':0}}}
        node={'sourceType':'ConfigTrackGroupSelectBehaviorData','sourcePointer':4120,'fields':{},'issues':[{'field':'conditions','code':'array-element-type-unresolved'}]}
        self.assertEqual(supplement_vectors(node,reader),1)
        self.assertEqual(node['issues'],[])
        self.assertEqual(node['fields']['conditions'][0]['y'],101010129)
        self.assertEqual(supplement_vectors(node,reader),0)
        reader.graph.data=struct.pack('<II',4124,2)+struct.pack('<3i',1,2,3)
        with self.assertRaisesRegex(ValueError,'exceeds'):
            reader.field(4120,field,())

    def test_fixed_vector_preserves_signed_q16_without_float_precision_loss(self):
        values=(12*65536,-3*65536,9007199254740993)
        reader=self.reader(struct.pack('<3q',*values),{});reader.readers['MyVector3']=0x6a6d0a0
        result=reader.field(4120,{'type':'MyVector3','readerRva':0x6a6d0a0},())
        self.assertEqual([result[k]['_serializedValue'] for k in ('x','y','z')],list(map(str,values)))
        self.assertTrue(all(v['fractionalBits']==16 for v in result.values()))
        with self.assertRaisesRegex(ValueError,'vector-reader-mismatch'):
            reader.field(4120,{'type':'MyVector3','readerRva':0x6a6e7b0},())
    def test_animation_curve_preserves_float_keys_weights_and_derives_length(self):
        schema={'Curve':{'Length':{'type':'float','derived':{'operation':'last-curve-key-time','arrayField':'keys'}},
            'keys':{'type':'ConfigArray<ConfigKeyframe>','offset':0,'readerRva':6}}}
        data=struct.pack('<II',4124,2)+struct.pack('<4f2i2f',0,15,0,-3,0,3,.25,.75)+struct.pack('<4f2i2f',.5,0,-3,0,0,0,0,0)
        reader=self.reader(data,schema);reader.readers['ConfigKeyframeSize']=32
        result=reader.object(4120,'Curve')
        self.assertEqual(result['issues'],[]);self.assertEqual(result['fields']['Length'],.5)
        self.assertEqual(result['fields']['keys'][0]['outWeight'],.75)
        reader.graph.data=struct.pack('<I',0)
        self.assertEqual(reader.object(4120,'Curve')['fields']['Length'],0.0)
        reader.graph.data=struct.pack('<II',4124,1)+struct.pack('<4f2i2f',0,1,float('inf'),0,0,0,0,0)
        self.assertIn('non-finite-animation-keyframe',[i['code'] for i in reader.object(4120,'Curve')['issues']])
    def test_inline_object_identity_preserves_64_bit_id_and_reader_guard(self):
        reader=self.reader(struct.pack('<qI',-8409193444379457226,42),{})
        reader.graph.strings={42:'current/leaf.asset'};reader.readers['UObjectId']=8
        result=reader.field(4120,{'type':'UObjectId','readerRva':8},())
        self.assertEqual(result,{'localId':'-8409193444379457226','assetPathId':42,'assetPath':'current/leaf.asset','null':False})
        with self.assertRaisesRegex(ValueError,'reader'):
            reader.field(4120,{'type':'UObjectId','readerRva':1},())

    def reader(self,data,schema):
        graph=AzurObjects.__new__(AzurObjects)
        graph.data=data
        return NativeFields(graph,schema,{'int':1,'bool':2,'float':3,'long':4,'VString':5,'array':6,'pointer':7},['Mode'])

    def test_primitive_enum_and_reader_mismatch(self):
        schema={'N':{'a':{'type':'int','offset':0,'readerRva':1},
                     'mode':{'type':'Mode','offset':0,'readerRva':1},
                     'bad':{'type':'int','offset':0,'readerRva':7}}}
        result=self.reader(struct.pack('<i',17),schema).object(4120,'N')
        self.assertEqual(result['fields']['a'],17)
        self.assertEqual(result['fields']['mode']['rawValue'],17)
        self.assertEqual(result['issues'][0]['code'],'reader-type-mismatch')

    def test_pointer_cycle_and_invalid_values_remain_explicit(self):
        schema={'N':{'child':{'type':'N','offset':0,'readerRva':7},
                     'flag':{'type':'bool','offset':4,'readerRva':2},
                     'unknown':{'type':'Vector3','unresolved':'unsupported'}}}
        result=self.reader(struct.pack('<IB',4120,9),schema).object(4120,'N')
        self.assertEqual(result['fields']['child']['unresolved'],'cycle-or-depth-limit')
        self.assertEqual({i['code'] for i in result['issues']},{'invalid-bool','getter-offset-unresolved'})

    def test_array_length_is_checked_before_reading(self):
        schema={'N':{'items':{'type':'ConfigArray<int>','offset':0,'readerRva':6}}}
        result=self.reader(struct.pack('<II',4124,999),schema).object(4120,'N')
        self.assertNotIn('items',result['fields'])
        self.assertIn('exceeds',result['issues'][0]['code'])

    def test_fixed_point_preserves_signed_64_bit_values(self):
        schema={'N':{'value':{'type':'MyFloat','offset':0,'readerRva':8}}}
        for value in [-(2**63),-65537,2**63-1]:
            reader=self.reader(struct.pack('<q',value),schema)
            reader.readers['MyFloat']=[8,9]
            result=reader.object(4120,'N')
            self.assertEqual(result['fields']['value'],{'_serializedValue':str(value),'fractionalBits':16})
            self.assertEqual(result['issues'],[])
        reader.readers['MyFloat']=10
        self.assertEqual(reader.object(4120,'N')['issues'][0]['code'],'fixed-point-reader-mismatch')

    def test_vector_and_curve_inline_storage(self):
        schema={'N':{'vector':{'type':'Vector3','offset':0,'readerRva':9},
                     'curve':{'type':'ConfigArray<MyCurveKeyframe>','offset':12,'readerRva':6}}}
        data=struct.pack('<3fII4q',1.5,-2,0,4136,1,0,2**60,-65536,65536)
        reader=self.reader(data,schema)
        reader.readers.update(Vector3=9,MyCurveKeyframeSize=32)
        node=reader.object(4120,'N')
        self.assertEqual(node['issues'],[])
        self.assertEqual(node['fields']['vector'],{'x':1.5,'y':-2.0,'z':0.0})
        self.assertEqual(node['fields']['curve'][0]['value']['_serializedValue'],str(2**60))
        reader.graph.data=struct.pack('<f',float('nan'))+data[4:]
        self.assertIn('non-finite-vector',[x['code'] for x in reader.object(4120,'N')['issues']])

    def test_curve_length_uses_last_source_key_time(self):
        schema={'N':{'Length':{'type':'MyFloat','derived':{'operation':'last-curve-key-time','arrayField':'keys'}},
                     'keys':{'type':'ConfigArray<MyCurveKeyframe>','offset':0,'readerRva':6}}}
        reader=self.reader(struct.pack('<II8q',4124,2,65536,1,2,3,196608,4,5,6),schema)
        reader.readers['MyCurveKeyframeSize']=32
        self.assertEqual(reader.object(4120,'N')['fields']['Length']['_serializedValue'],'196608')
        reader.graph.data=struct.pack('<I',0)
        self.assertEqual(reader.object(4120,'N')['fields']['Length']['_serializedValue'],'0')


if __name__=='__main__':unittest.main()
