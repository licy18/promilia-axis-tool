import copy
import importlib.util
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
spec=importlib.util.spec_from_file_location('runtime_skill_tables',Path('scripts/client-all-character-runtime-data.py'))
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


class SummonSkillTablesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        read=lambda path:json.loads(Path(path).read_text(encoding='utf-8'))
        cls.source=read('src/data/generated/cn-character-sources/cnCharacterSource_107001.json')
        root=Path('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable')
        cls.tables={name:read(root/(name+'.json'))['rows'] for name in ('skill','skill_level','skillsub_logic')}

    def stale(self):
        source=copy.deepcopy(self.source)
        ids={row['skillId'] for row in source['summonSource']['skills']}
        for name in self.tables:
            source['sourceTables'][name]=[row for row in source['sourceTables'][name]
                if row.get('skillId',row.get('id')) not in ids]
        return source

    def test_restores_real_elf_info_without_borrowing_hero_tags_and_is_idempotent(self):
        source=self.stale();before=copy.deepcopy(source)
        result=module.complete_summon_skill_tables(source,self.tables)
        self.assertEqual(result['missingSkillInfoIds'],[])
        self.assertEqual(result['added']['skillsub_logic'],[48005601,48005602,48005603,48005604])
        row=next(row for row in source['sourceTables']['skillsub_logic'] if row['skillId']==48005601)
        self.assertEqual(row['skillTag'],'0')
        self.assertEqual({k:v for k,v in source.items() if k!='sourceTables'},
                         {k:v for k,v in before.items() if k!='sourceTables'})
        for name,rows in before['sourceTables'].items():
            if name not in self.tables:self.assertEqual(source['sourceTables'][name],rows)
            else:self.assertEqual(source['sourceTables'][name][:len(rows)],rows)
        self.assertFalse(any(module.complete_summon_skill_tables(source,self.tables)['added'].values()))

    def test_conflicting_known_info_cannot_silently_replace_current_source(self):
        source=self.stale()
        row=copy.deepcopy(next(row for row in self.tables['skillsub_logic'] if row['skillId']==48005601))
        row['skillTag']='3';source['sourceTables']['skillsub_logic'].append(row)
        with self.assertRaisesRegex(ValueError,'唯一一致行'):
            module.complete_summon_skill_tables(source,self.tables)

    def test_absent_source_is_reported_without_synthetic_empty_or_hero_info(self):
        source=self.stale();tables={**self.tables,'skillsub_logic':[
            row for row in self.tables['skillsub_logic'] if row['skillId']!=48005601]}
        result=module.complete_summon_skill_tables(source,tables)
        self.assertEqual(result['missingSkillInfoIds'],[48005601])
        self.assertFalse(any(row['skillId']==48005601 for row in source['sourceTables']['skillsub_logic']))


if __name__=='__main__':unittest.main()
