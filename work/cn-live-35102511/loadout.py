"""Build current loadout demands and compile them against decoded 35102511 objects."""
import argparse
from collections import defaultdict
from pathlib import Path

from prepare import BUILD, CONFIG, OLD, REPO, SNAPSHOT, module
from catalogs import compact
from client.semantic import read_json, write_json


def prepare(root):
    base = root/'native-tables'/CONFIG
    current = lambda name: read_json(base/f'{name}.json')['rows']
    old = read_json(OLD/'loadout-native-roots-3217420.json')['records']
    entries = {row['Id']:row for row in current('skill_entry')}
    levels = defaultdict(list)
    for row in current('skill_level'):
        levels[(row['skillId'],row['level'])].append(row)
    records = []
    for previous in old:
        entry = entries.get(previous['entryRowId'])
        skill = entry['skillId'] if entry else previous['skillId']
        level = entry['skillLv'] if entry else previous['level']
        variants = levels[(skill,level)]
        control = (entry and entry['subSkillId']) or (variants[0]['subSkillId'] if len(variants)==1 else previous['subSkillId'])
        if previous['entryRowId'] is not None and entry is None:
            raise ValueError(f'Missing current skill entry {previous["entryRowId"]}')
        records.append({**previous, 'skillId':skill,'level':level,
            'subSkillId':control,'sourceLevelRowIds':[row['id'] for row in variants]})
    soul_skills = {10086:1900690,10148:1900700,10164:1900680}
    supported_souls = {row['owner'] for row in records if row['origin']=='soulessence'} | soul_skills.keys()
    if len(supported_souls)!=80 or not supported_souls <= {row['id'] for row in current('soulessence')}:
        raise ValueError('Current loadout soul roster does not match verified skill entries')
    for owner, skill in soul_skills.items():
        for entry in sorted((x for x in entries.values() if x['skillId']==skill),key=lambda row:row['skillLv']):
            level = entry['skillLv']
            [variant] = levels[(skill,level)]
            control = variant['subSkillId']
            records.append({'origin':'soulessence','owner':owner,'skillId':skill,'level':level,'entryRowId':entry['Id'],
                'sourceLevelRowIds':[variant['id']], 'subSkillId':control,'subskillControlPaths':[str(control)]})
    write_json(root/'loadout-roots.json',{'build':BUILD,'sourceSnapshotId':SNAPSHOT,'records':records})



def build(root):
    graph = read_json(root/'loadout/loadout-native-sources-3217420.json')
    if graph['build'] != BUILD or graph['sourceSnapshotId'] != SNAPSHOT:
        raise ValueError('Merged loadout source identities differ')
    compiler = module('equipment', REPO/'scripts/client-equipment-effects.py')
    table_path = root/'native-tables'/CONFIG
    def table(name): return read_json(table_path/f'{name}.json')
    previous = read_json(REPO/'src/data/cn3217420LoadoutEffects.json')
    nodes = {row['key']:row for row in graph['records']}
    controls = {row['controlId']:row for row in graph['controls']}
    formulas = {row['id']:row for row in graph['formulaPrograms']}
    overrides = defaultdict(list)
    for row in table('skillsub_ele_value')['rows']:
        overrides[(row['skillId'],row['level'])].append(row)
    entries = {row['Id']:row for row in table('skill_entry')['rows']}
    supported_old = {(rec['skillId'],rec.get('level')):rec for rec in previous['gradeSkills']}
    grade, sets = {}, []
    for record in read_json(root/'loadout-roots.json')['records']:
        skill, level = record['skillId'],record['level']
        set_id = record['owner'] if record['origin']=='equipment-set' else None
        key = (skill, level)
        if set_id is None and key in grade:
            continue
        control = controls[record['subSkillId'] if record['subskillControlPaths'] else skill]
        # Source references may contain control and behavior objects. Only
        # native element records are input to equipment effect compilation.
        objects = [nodes[k] for k in control['objectKeys'] if 'elementConfigId' in nodes[k]['data']['fields']]
        bindings = {item['data']['fields']['elementConfigId'] for item in objects}
        selected = [row for row in overrides[key] if row['elementId'] in bindings]
        entry = entries.get(record['entryRowId'], {})
        payload = {'build':BUILD,'sets':[{'setId':set_id,'skillId':skill,'objects':objects}],
            'formulaPrograms':formulas,'nativeOwnerElementDefinitions':graph['ownerDefinitions'],
            'nativeDamageSlotReference':True,'nativeTeamShieldReference':True,
            'nativeAfterGetSpReference':True, 'nativeHeroAcquisitionReference':True}
        try:
            objects = compiler.apply_grade_overrides(objects,selected,build=BUILD)
        except ValueError as error:
            result = {'setId':set_id,'skillId':skill,'rules':[],'supported':False,'issues':[{'reason':str(error)}]}
        else:
            payload['sets'][0]['objects']=objects
            result = compiler.compile_effects(payload, source_exit_reference=True)['sets'][0]
            # The runtime's existing persistent/reaction forms also require
            # complete native source closure, not a fabricated event rule.
            if not result['supported'] and result.get('rules')==[]:
                passive=compiler.compile_persistent_properties(objects, source_exit_reference=True, build=BUILD)
                if passive:
                    result.update(initialEffects=passive, supported=True, issues=[])
            reaction=compiler.compile_actor_hp_reaction(objects,formulas)
            if reaction:
                result.update(actorHpReaction=reaction, rules=[], supported=True, issues=[])
        result.update(level=level,controlSource=control['source'],subSkillId=control['controlId'],overrides=selected)
        if entry:
            result.update(skillEntryId=entry['skillEntryId'],entryRowId=entry['Id'],skillType=entry['skillType'])
        if set_id is None:
            grade[key]=result
        else:
            sets.append(result)

    scope = {10086:1900690,10148:1900700,10164:1900680}
    missing=[row for (skill,_),row in grade.items() if skill in scope.values() and not row['supported']]
    if missing:
        raise ValueError([(r['skillId'],r['level'],r['issues']) for r in missing])
    result={**{k:previous[k] for k in ('kind','inputContract','initialPolicy','switchInputContract','runtimeReadyWithoutEvents')},
        'build':BUILD,'dataBuild':BUILD,'sourceSnapshotId':SNAPSHOT,'sets':sets,'gradeSkills':list(grade.values()),
        'skillTagsByControlId':{str(row['skillId']):[int(tag) for tag in row['skillTag'].split('|') if tag]
            for row in table('skillsub_logic')['rows']},
        'source':{'manifest':'work/cn-live-35102511/source-manifest.json','skillTagTable':table('skillsub_logic')['source'],
            'nativeGraph':'cn35102511LoadoutNativeSources.json'},
        'nativeElementDefinitions':graph['ownerDefinitions']+graph['targetDefinitions'],
        'nativeElementDefinitionsSource':'work/cn-live-35102511/source-manifest.json'}
    write_json(root/'LoadoutEffects.json',result)
    compact(REPO/'src/data'/f'cn{BUILD}LoadoutNativeSources.json',graph)
    regressions = [key for key, row in supported_old.items() if row['supported'] and not grade.get(key,{}).get('supported')]
    print({'grades':len(grade),'supported':sum(row['supported'] for row in grade.values()),
        'sets':len(sets),'newSoulsSupported':15,'previouslySupportedNowPending':regressions})


if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('scratch',type=Path)
    p.add_argument('phase',choices=['prepare','build'])
    a=p.parse_args()
    (prepare if a.phase=='prepare' else build)(a.scratch.resolve())


