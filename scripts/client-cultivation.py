"""Compile native cultivation sources without inheriting legacy stat formulas."""
import argparse
from pathlib import Path
from client.semantic import read_json, write_json
from client.formats import FormatError

TABLES = ('hero','hero_level','hero_rank','hero_grade','hero_grade_effect','hero_break',
          'template_herolevel','template_hero','template_value','unit_property','soulessence','soulessence_level','soulessence_rank',
          'soulessence_grade','soulessence_value','accessory','accessory_main',
          'accessory_level','accessory_sub','accessory_sub_parameter','accessory_set',
          'accessory_quality','accessory_upgrade','accessory_skillEntry','skill_entry',
          'skill','skill_level','skillsub_attrup','battle_info')

def compile_catalog(snapshot):
    tables, sources = {}, {}
    for name in TABLES:
        path = snapshot/'Assets/ResourcesAssets/Config/NewTable'/(name+'.json')
        document = read_json(path)
        source = document.get('source',{})
        if source.get('directory') != 'native-table-data':
            raise FormatError('native cultivation provenance required: '+name)
        tables[name] = document['rows']
        sources[name] = {**source,'file':str(path)}
    if len({(s.get('build'),s.get('container'),s.get('strings')) for s in sources.values()}) != 1:
        raise FormatError('mixed cultivation sources')
    return {'schemaVersion':1,'kind':'native-cultivation-catalog','build':sources['hero']['build'],
            'rulesetId':'cn-pc-0.3.0.6','tables':tables,'sources':sources,
            'combatRuntimeReady':False}

def equipment_ui_catalog(snapshot, catalog):
    # IDs are scoped to a language table. Merging different tables silently
    # overwrites set/quality labels with unrelated attribute descriptions.
    names_by_table = {}
    for table in ('accessory','accessory_quality','accessory_set','battle_info','skill_entry'):
        file=snapshot/'Assets/ResourcesLang/chs/Table'/('lang_'+table+'.json')
        names_by_table[table]={str(row['id']):row['value'] for row in read_json(file)['rows']}
    fields = {
        'accessory': ('id','name','rarity','type','mainAttr','elementAttr','subAttr','setId'),
        'accessory_level': ('accessoryId','level','rarity'),
        'accessory_main': ('id','groupId','level','battleInfo','value','mainAttrId'),
        'accessory_quality': ('id','name','value'),
        'accessory_upgrade': ('rarity','grade'),
        'accessory_set': ('id','name','skill'),
        'accessory_skillEntry': ('id','groupId','subAttrId','star','skillId','skillLv'),
        'skill_entry': ('Id','skillEntryId','skillLv','skillName','mainAttr','skillId','subSkillId','skillType'),
        'skill': ('id','skillType'),
        'skill_level': ('id','skillId','level','subSkillId'),
        'skillsub_attrup': ('id','attributeList'),
        'battle_info': ('attrVal','attrID','name','isRatio','attrGroup'),
    }
    tables = {}
    needed_skills = {r['skillId'] for r in catalog['tables']['skill_entry'] if r['skillId']}
    for row in catalog['tables']['accessory_set']:
        needed_skills.update(int(token.split('#')[1]) for token in row['skill'].split('|'))
    for name, keys in fields.items():
        names=names_by_table.get(name,{})
        source_rows = catalog['tables'][name]
        if name == 'skill': source_rows = [r for r in source_rows if r['id'] in needed_skills]
        if name == 'skill_level': source_rows = [r for r in source_rows if r['skillId'] in needed_skills]
        tables[name] = [{**{k:r[k] for k in keys},
            **({'displayName':names.get(str(r.get('name',r.get('skillName'))),str(r.get('id',r.get('Id',r.get('attrVal')))))}
               if 'name' in r or 'skillName' in r else {})} for r in source_rows]
    return {'kind':'native-equipment-catalog','rulesetId':catalog['rulesetId'],'build':catalog['build'],'tables':tables}

if __name__ == '__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--snapshot',type=Path,required=True)
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--equipment-ui-out',type=Path)
    args=ap.parse_args()
    result=compile_catalog(args.snapshot)
    write_json(args.out,result)
    if args.equipment_ui_out:
        write_json(args.equipment_ui_out,equipment_ui_catalog(args.snapshot,result))
    print({name:len(rows) for name,rows in result['tables'].items()})
