"""Create a focused, reproducible CN hero source intake for runtime integration."""
import argparse,gzip,json
from client.hero_action_program import compile_action_programs
from pathlib import Path
from client.hero_bundle import compile_hero_bundle,bind_occurrence_forms,bind_damage_levels,bind_effective_damage_levels,supplement_vectors,bind_hero_unit,attach_projectile_damage


def build(root,hero_id,out,schema_path=None,bullet_graph=None):
    read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
    contracts=root/'source-contracts-2160028-v5'
    report=read(contracts/'report.json')
    if str(report['build'])!='2160028':raise ValueError('current source contracts required')
    cultivation=read(root/'native-cultivation.json')
    result=compile_hero_bundle(read(contracts/'owners'/f'hero-{hero_id}.json'),cultivation,
        read(root/'skill-text-preview.json'),read(contracts/'controls.json'))
    table_root=root/'tables-2160028-native-language/Assets/ResourcesAssets/Config/NewTable'
    units,colliders,runtime_colliders=(read(table_root/(name+'.json')) for name in ('unit','unit_collider','unit_collider_runtime'))
    if any(str(doc['source']['build'])!='2160028' or doc['source']['directory']!='native-table-data' for doc in (units,colliders,runtime_colliders)):
        raise ValueError('current native unit/collider tables required')
    result['unitBinding']=bind_hero_unit(result['hero'],units['rows'],colliders['rows'],runtime_colliders['rows'])
    result['unitBinding']['sources']={'unit':units['source'],'unit_collider':colliders['source'],'unit_collider_runtime':runtime_colliders['source']}
    native_root=root/'native-controls-2160028-v2'
    native_report=read(native_root/'report.json')
    if str(native_report['build'])!='2160028':raise ValueError('current native controls required')
    files={r['skillId']:r['output'] for r in native_report['records']}
    overrides=read(root/'tables-2160028-native-language/Assets/ResourcesAssets/Config/NewTable/skillsub_ele_value.json')
    if str(overrides['source']['build'])!='2160028':raise ValueError('current damage overrides required')
    for control in result['controls']:
        control['rootOccurrences']=bind_occurrence_forms(read(native_root/files[control['skillId']]),control['rootOccurrences'])
    projectile_objects=attach_projectile_damage(result['controls'],read(bullet_graph),result['ownerKey']) if bullet_graph else []
    if bullet_graph:
        result['projectileGraphSource']=str(bullet_graph.resolve())
        result['summary']['reachableDamageSourceCount']=len({d['sourceKey'] for c in result['controls'] for d in c['damageLeaves']})
    control_index={c['skillId']:c for c in result['controls']}
    bind_effective_damage_levels(result['skills'],cultivation['tables'],control_index,overrides['rows'])
    for skill in result['skills']:
        for level in skill['levels']:
            control=control_index.get(level['controlId'])
            if control:level['damageBindings']=bind_damage_levels(control,skill['skillId'],level['sourceRow']['level'],overrides['rows'])
    keys={key for c in result['controls'] for key in c['objectKeys']};objects=[]
    with gzip.open(contracts/'objects.jsonl.gz','rt',encoding='utf8') as stream:
        for line in stream:
            node=json.loads(line)
            if node['key'] in keys:objects.append(node)
    result['missingObjectKeys']=sorted(keys-{o['key'] for o in objects})
    existing={o['key'] for o in objects}
    for node in projectile_objects:
        key=node['source']['assetPath']+'|'+node['source']['localId']
        if key not in existing:objects.append({'key':key,**node});existing.add(key)
    if schema_path is not None:
        from client.azur_objects import AzurObjects
        from client.mmap_tables import VStrings
        from client.native_fields import NativeFields
        decoded=root/'decoded-2160028-v2'
        graph=AzurObjects(next(decoded.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(decoded.glob('*vstring_vstring*')).read_bytes()))
        reader=NativeFields(graph,read(schema_path)['types'],{'Vector3':0x6a6e7b0,'MyVector3':0x6a6d0a0,'UObjectId':0x33f0880,'bool':0x6a6ac30,'float':0x6a6d440,'long':0x6a6c9a0,'uint':[0x33f06b0,0x6a6d760],'array':0x6a6a690,'Vector3IntSize':12})
        result['fieldSupplement']={'schema':str(schema_path.resolve()),'addedFields':sum(supplement_vectors(o,reader) for o in objects)}
    result['sourceRoot']=str(root.resolve());result['objectFile']='objects.jsonl.gz'
    nodes={o['key']:o for o in objects}
    for skill in result['skills']:
        groups=[level.get('damageBindings',[]) for level in skill['levels']]+[level['bindings'] for level in skill.get('effectiveDamageLevels',[])]
        for bindings in groups:
            for binding in bindings:
                obj=nodes.get(binding['sourceKey'])
                if obj:
                    binding['sourceFields']={k:obj['data']['fields'][k] for k in (
                        'damageType','damageElementalType','recoverSP','petRecoverSP','recoverInterval','weakBreakDamageRate',
                        'snapshot','ignoreDamageEvent','minimunHpValue','useOneBreak','affectedEntityTypeData') if k in obj['data']['fields']}
                    binding['unresolvedSourceFields']=obj['data']['issues']
    out.mkdir(parents=True,exist_ok=True)
    programs=compile_action_programs(result,objects)
    (out/'action-programs.json').write_text(json.dumps(programs,ensure_ascii=False,indent=2),encoding='utf8')
    result['actionProgramFile']='action-programs.json'
    (out/'intake.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    with gzip.open(out/'objects.jsonl.gz','wt',encoding='utf8') as stream:
        for node in objects:stream.write(json.dumps(node,ensure_ascii=False)+'\n')
    lines=[f"# {result['name']}三测接入清单",'',f"来源：CN 0.3.0.6 / {result['build']}；角色 {hero_id}。",
        '','这是来源清单，尚未成为可执行角色。培养派生技能保留激活证据，不自动视为常驻。',
        '',str(result['summary']),'','|技能ID|来源|等级数|控制ID|','|---|---|---|---|']
    for s in result['skills']:
        lines.append(f"|{s['skillId']}|{', '.join(sorted({o['kind'] for o in s['origins']}))}|{len(s['levels'])}|{', '.join(map(str,sorted({l['controlId'] for l in s['levels']})))}|")
    lines+=['','## 下一步','','先接普攻首段的输入分支、命中记录与三值，再扩展强化形态、缘结值和派生重击。',
        '其他分支包括弹道、独立子技能、培养解锁与技能消耗；不能把所有track同时执行。',
        '',f"来源缺口：{len(result['issues'])}；缺对象：{len(result['missingObjectKeys'])}。"]
    (out/'REPORT.md').write_text('\n'.join(lines)+'\n',encoding='utf8')
    return result['summary']


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root',type=Path,default=Path('work/cb3-cn-0306'))
    p.add_argument('--hero',type=int,required=True);p.add_argument('--out',type=Path,required=True)
    p.add_argument('--schema',type=Path)
    p.add_argument('--bullet-graph',type=Path)
    a=p.parse_args();print(build(a.root,a.hero,a.out,a.schema,a.bullet_graph))
