"""从原生公式操作数补全角色元素查询闭包，复用已有解码对象。"""
import argparse
import gzip
import importlib.util
import json
import sys
from pathlib import Path
from client.hero_bundle import supplement_vectors
from client.native_layer_dependencies import collect_layer_dependency_closure,collect_special_runtime_catalog

def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))

def write(path,value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,default=Path('work/cn-all-characters/source-with-bullets'))
    parser.add_argument('--out',type=Path,default=Path('work/cn-all-characters/source-with-native-layers'))
    parser.add_argument('--roster',type=Path,default=Path('work/cn-all-characters/roster.json'))
    parser.add_argument('--tables',type=Path,default=Path('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable'))
    args=parser.parse_args();root=Path('work/cb3-cn-0306')
    spec=importlib.util.spec_from_file_location('cn_hero_layer_context',Path(__file__).with_name('client-hero-bullets.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    context=module.create_context(root,root/'object-schema-v9.json')
    runtime_catalog=collect_special_runtime_catalog(read(args.tables/'game.json')['rows'],(root/'code/dump/dump.cs').read_text(encoding='utf-8'))
    roster=read(args.roster)
    formulas=read(root/'source-contracts-2160028-v5/formulas.json');records=[]
    for hero in roster['characters']:
        source=args.source/f'hero-{hero["characterId"]}';target=args.out/f'hero-{hero["characterId"]}'
        bundle=read(source/'intake.json');programs=read(source/'action-programs.json')
        if bundle['sourceSnapshotId']!=roster['sourceSnapshotId']:raise ValueError('当前角色来源不匹配')
        with gzip.open(source/'objects.jsonl.gz','rt',encoding='utf-8') as stream:objects=list(map(json.loads,stream))
        result=collect_layer_dependency_closure(programs['programs'],objects,formulas,context['elements'],context['by_key'],
            supplement=lambda node:supplement_vectors(node,context['reader']),runtime_catalog=runtime_catalog)
        bundle['semanticLayerDependencies']={'source':(target/'layer-query-dependencies.json').as_posix(),
            'addedObjectCount':len(result['addedKeys']),'queryCount':len(result['queries']),'issues':result['issues'],'runtimeAccepted':False}
        bundle['projectileGraphSource']=(target/'bullet-graph.json').as_posix()
        write(target/'intake.json',bundle);write(target/'action-programs.json',programs)
        write(target/'bullet-graph.json',read(source/'bullet-graph.json'))
        write(target/'layer-query-dependencies.json',{**{key:value for key,value in result.items() if key!='objects'},
            'runtimeCatalog':runtime_catalog,'runtimeCatalogSource':{'game':(args.tables/'game.json').as_posix(),
                'enum':(root/'code/dump/dump.cs').as_posix()}})
        with gzip.open(target/'objects.jsonl.gz','wt',encoding='utf-8') as stream:
            for node in result['objects']:stream.write(json.dumps(node,ensure_ascii=False,separators=(',',':'))+'\n')
        record={'characterId':hero['characterId'],'objects':len(result['objects']),'added':len(result['addedKeys']),
            'queries':len(result['queries']),'issues':result['issues'],'runtimeAccepted':False}
        records.append(record);print(json.dumps(record,ensure_ascii=False),flush=True)
        write(args.out/'report.json',{'sourceSnapshotId':roster['sourceSnapshotId'],'records':records,'wholeRosterAccepted':False})

if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8');main()
