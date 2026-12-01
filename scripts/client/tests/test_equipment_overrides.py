import importlib.util
import unittest
from pathlib import Path

spec=importlib.util.spec_from_file_location('equipment_effects',Path(__file__).resolve().parents[2]/'client-equipment-effects.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


class EquipmentOverrideTest(unittest.TestCase):
    def source(self):
        return [{'source':{'type':'ConfigTChangePropertyElementParams'},'data':{'fields':{
            'elementConfigId':199999171,'time':15000,'changePeopertyConditionArrayDatas':[],
            'formulaParams':{'fields':{'formulaParamValues':[1000,22,33,44,55,66,10000]}}}}}]

    def test_current_level_row_uses_one_based_sparse_replacement_without_mutation(self):
        source=self.source()
        row={'elementId':199999171,'valueParam':'1#350|7#10000','overrideDuration':0}
        result=module.apply_grade_overrides(source,[row])[0]['data']['fields']
        self.assertEqual(result['formulaParams']['fields']['formulaParamValues'],[350,22,33,44,55,66,10000])
        self.assertEqual(result['time'],15000)
        self.assertEqual(source[0]['data']['fields']['formulaParams']['fields']['formulaParamValues'][0],1000)
        row['overrideDuration']=12000
        self.assertEqual(module.apply_grade_overrides(source,[row])[0]['data']['fields']['time'],12000)

    def test_ambiguous_source_and_duplicate_parameter_are_rejected(self):
        row={'elementId':199999171,'valueParam':'1#350','overrideDuration':0}
        for objects,rows in [(self.source()*2,[row]),(self.source(),[row,row]),
                             (self.source(),[{**row,'valueParam':'1#350|1#400'}]),
                             (self.source(),[{**row,'valueParam':'0#350'}])]:
            with self.assertRaises(ValueError):module.apply_grade_overrides(objects,rows)

    def test_direct_sp_level_override_preserves_other_parameters_and_rejects_duration(self):
        source=self.source();source[0]['source']['type']='ConfigTSpElementParams'
        fields=source[0]['data']['fields'];fields['elementConfigId']=199999169
        fields.pop('changePeopertyConditionArrayDatas');fields.pop('time')
        row={'elementId':199999169,'valueParam':'1#7|7#10000','overrideDuration':0}
        result=module.apply_grade_overrides(source,[row])[0]['data']['fields']
        self.assertEqual(result['functionParams'],[7,22,33,44,55,66,10000])
        with self.assertRaises(ValueError):module.apply_grade_overrides(source,[{**row,'overrideDuration':1000}])


if __name__=='__main__':unittest.main()
