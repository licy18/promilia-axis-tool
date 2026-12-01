"""使用一次原生对象上下文补全全角色弹体闭包及等级伤害绑定。"""
import argparse
import gzip
import importlib.util
import json
import sys
from pathlib import Path
from client.hero_bundle import attach_projectile_damage, bind_damage_levels, bind_effective_damage_levels
from client.hero_action_program import compile_action_programs


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(path,value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,default=Path('work/cn-all-characters/source'))
    parser.add_argument('--out',type=Path,default=Path('work/cn-all-characters/source-with-bullets'))
    parser.add_argument('--roster',type=Path,default=Path('work/cn-all-characters/roster.json'))
    args=parser.parse_args()
    root=Path('work/cb3-cn-0306');schema=root/'object-schema-v9.json'
    spec=importlib.util.spec_from_file_location('cn_hero_bullet_source',Path(__file__).with_name('client-hero-bullets.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    context=module.create_context(root,schema)
    roster=read(args.roster)
    cultivation=read(root/'native-cultivation.json')
    overrides=read(root/'tables-2160028-native-language/Assets/ResourcesAssets/Config/NewTable/skillsub_ele_value.json')['rows']
    records=[]
    for hero in roster['characters']:
        hero_id=hero['characterId'];source=args.source/f'hero-{hero_id}';target=args.out/f'hero-{hero_id}'
        try:
            counts=module.collect(root,source,schema,context=context,output=target/'bullet-graph.json')
            graph=read(target/'bullet-graph.json');graph.update(sourceSnapshotId=roster['sourceSnapshotId'],dataBuild=roster['dataBuild'])
            write(target/'bullet-graph.json',graph)
            bundle=read(source/'intake.json')
            additional=attach_projectile_damage(bundle['controls'],graph,bundle['ownerKey'])
            controls={c['skillId']:c for c in bundle['controls']}
            bind_effective_damage_levels(bundle['skills'],cultivation['tables'],controls,overrides)
            for skill in bundle['skills']:
                for level in skill['levels']:
                    control=controls.get(level['controlId'])
                    if control:level['damageBindings']=bind_damage_levels(control,skill['skillId'],level['sourceRow']['level'],overrides)
            with gzip.open(source/'objects.jsonl.gz','rt',encoding='utf-8') as stream:
                objects={node['key']:node for node in map(json.loads,stream)}
            for node in additional:
                key=f'{node["source"]["assetPath"]}|{node["source"]["localId"]}'
                if key not in objects:objects[key]={'key':key,**node}
            bundle['projectileGraphSource']=(target/'bullet-graph.json').as_posix()
            programs=compile_action_programs(bundle,list(objects.values()))
            programs.update(sourceSnapshotId=roster['sourceSnapshotId'],dataBuild=roster['dataBuild'])
            write(target/'intake.json',bundle);write(target/'action-programs.json',programs)
            with gzip.open(target/'objects.jsonl.gz','wt',encoding='utf-8') as stream:
                for node in objects.values():stream.write(json.dumps(node,ensure_ascii=False,separators=(',',':'))+'\n')
            record={'characterId':hero_id,'name':hero['name'],'status':'projectile-source-compiled',**counts,
                'sourceIssues':graph['issues'],'runtimeIntegrated':False}
        except Exception as error:
            record={'characterId':hero_id,'name':hero['name'],'status':'projectile-source-failed','error':str(error),'runtimeIntegrated':False}
        records.append(record);print(json.dumps(record,ensure_ascii=False),flush=True)
        write(args.out/'report.json',{'sourceSnapshotId':roster['sourceSnapshotId'],'records':records,
            'compiledCount':sum(r['status']=='projectile-source-compiled' for r in records),'wholeRosterAccepted':False})
    if any(r['status']=='projectile-source-failed' for r in records):raise ValueError('部分弹体闭包编译失败，见报告')


if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8');main()
