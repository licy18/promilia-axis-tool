import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from client.skill_text import compile_skill_texts, preview_cn_skill_description
from client.semantic import write_json
from client.formats import FormatError


class SkillTextTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.sources = {}
        self.put('skill',[{'id':2,'name':'22'},{'id':1,'name':'11'}])
        self.put('skill_level',[{'id':8,'skillId':1,'level':3,'skillDescribe':'9007199254740993',
                               'name':'31||33','value':'10%||30%'}])
        self.put('skill',[{'id':11,'value':'first'},{'id':22,'value':'second'}],True)
        self.put('skill_level',[{'id':'9007199254740993','value':'hit {0}, other {2}'},
                                {'id':31,'value':'a'},{'id':33,'value':'c'}],True)

    def put(self,name,rows,lang=False,container='same'):
        directory = 'ResourcesLang/chs/Table' if lang else 'ResourcesAssets/Config/NewTable'
        path = self.root/'Assets'/directory/(('lang_' if lang else '')+name+'.json')
        write_json(path,{'rows':rows,'source':{'build':'test','container':container,
            'strings':'same-strings','language':'chs' if lang else None,'directory':'native-table-data'}})

    def test_identity_large_id_and_empty_slots(self):
        result = compile_skill_texts(self.root)
        row = result['rows'][0]
        self.assertEqual(row['skillName']['text'],'first')
        self.assertEqual(row['level'],3)
        self.assertEqual(row['displayValueSlots'],['10%','','30%'])
        self.assertEqual([x['text'] for x in row['fields']['name']],['a',None,'c'])
        self.assertEqual(row['placeholderIndices'],[0,2])
        self.assertEqual(result['issues'],[])

    def test_missing_references_and_slots_do_not_shift(self):
        self.put('skill_level',[{'id':'9007199254740993','value':'hit {1}, other {7}'}],True)
        result = compile_skill_texts(self.root)
        self.assertEqual([x['slot'] for x in result['issues'] if x['code']=='display-value-slot-missing'],[1,7])
        self.assertEqual(result['rows'][0]['fields']['name'][2]['status'],'missing')

    def test_same_build_different_container_rejected(self):
        self.put('skill',[],True,container='old-raw')
        with self.assertRaises(FormatError):compile_skill_texts(self.root)

    def test_duplicate_language_ids_rejected(self):
        self.put('skill',[{'id':11,'value':'first'},{'id':'11','value':'wrong'}],True)
        with self.assertRaises(FormatError):compile_skill_texts(self.root)

    def test_cn_formatter_stops_at_absent_index(self):
        result=preview_cn_skill_description('hit {0}, later {2}',['10%','20%','30%'])
        self.assertEqual(result['text'],'hit\u00a010%,\u00a0later\u00a0{2}')
        self.assertEqual(result['remainingPlaceholders'],[2])
        self.assertEqual(result['stoppedAtAbsentPlaceholder'],1)

    def test_cn_formatter_keeps_empty_slot_and_replaces_all_occurrences(self):
        result=preview_cn_skill_description('{0}/{0}/{1}/{2}',['10%','','30%'])
        self.assertEqual(result['text'],'10%/10%/{1}/30%')
        self.assertEqual(result['remainingPlaceholders'],[1])

    def test_cn_formatter_does_not_invent_lua_pairs_order(self):
        self.assertEqual(preview_cn_skill_description('{0}/{1}',['{1}','x'])['status'],
                         'unresolved-replacement-order')


if __name__ == '__main__':unittest.main()
