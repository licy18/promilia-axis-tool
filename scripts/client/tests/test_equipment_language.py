import importlib.util,json,tempfile,unittest
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
spec=importlib.util.spec_from_file_location('cultivation',Path(__file__).resolve().parents[2]/'client-cultivation.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


class EquipmentLanguageTest(unittest.TestCase):
    def test_reused_ids_are_resolved_in_their_own_table(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);lang=root/'Assets/ResourcesLang/chs/Table';lang.mkdir(parents=True)
            labels={'accessory':'武器甲','accessory_quality':'新手','accessory_set':'套装甲','battle_info':'攻击','skill_entry':'词条甲'}
            for table,label in labels.items():
                (lang/('lang_'+table+'.json')).write_text(json.dumps({'rows':[{'id':42,'value':label}]}),encoding='utf-8')
            tables={name:[] for name in module.TABLES}
            tables['accessory_set']=[{'id':7,'name':'42','skill':'2#10'}]
            tables['accessory_quality']=[{'id':1,'name':'42','value':6000}]
            tables['battle_info']=[{'attrVal':1,'attrID':'ATK','name':'42','isRatio':0,'attrGroup':'1|1'}]
            result=module.equipment_ui_catalog(root,{'tables':tables,'build':'2160028','rulesetId':'cn-pc-0.3.0.6'})
            self.assertEqual(result['tables']['accessory_set'][0]['displayName'],'套装甲')
            self.assertEqual(result['tables']['accessory_quality'][0]['displayName'],'新手')
            self.assertEqual(result['tables']['battle_info'][0]['displayName'],'攻击')


if __name__=='__main__':unittest.main()
