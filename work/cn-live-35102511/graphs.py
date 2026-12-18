"""Resolve live default-package Unity objects and publish verified graph receipts."""
import argparse
import json
from pathlib import Path

from prepare import BUILD, CONFIG, DEFAULT_BUILD, HERE, OLD, REPO, SNAPSHOT, module, sha, verify_slice
from client.intake import configure_unity, export_unity
from client.semantic import read_json, write_json

PREFIX = 'Assets/ResourcesAssets/'


def read_live_objects(root, archive, extractor, paths, *, object_types=None, allow_missing=False):
    native = module('live_manifest',extractor/'work/cn-pc-3217420-text-tables/export.py')
    native.BUILD = DEFAULT_BUILD
    path, manifest, digest = native.checked_manifest('default_package')
    pool = native.Strings((archive/'new-pool.bin').read_bytes())
    paths_by_case = {item.lower():item for item in paths}
    selected = {}
    for item in manifest['assets']:
        asset_path = (pool.get(item.asset_path_key) or '').lower()
        if asset_path not in paths_by_case:
            continue
        if asset_path in selected:
            raise ValueError(f'Ambiguous manifest asset {asset_path}')
        selected[asset_path] = item
    if set(paths_by_case) != set(selected) and not allow_missing:
        raise ValueError(f'Missing live objects: {sorted(set(paths_by_case)-set(selected))}')
    pack_ids = {manifest['bundles'][item.bundle_id].pack_res_id for item in selected.values()}
    resolved = native.parse_manifest(path,resolve_pack_ids=pack_ids)
    if resolved['source'] != manifest['source']:
        raise ValueError('Manifest changed during native object export')
    configure_unity(read_json(REPO/'scripts/client/profiles/cn-0306-format.json'))
    exports = root/'unity-objects'
    exports.mkdir(exist_ok=True)
    for asset_path, item in sorted(selected.items()):
        bundle = manifest['bundles'][item.bundle_id]
        physical = resolved['pack_res'][bundle.pack_res_id]
        raw = verify_slice(physical.pack_res_name,bundle.file_offset,bundle.file_size,bundle.file_crc)
        parsed = exports/f'{item.bundle_id}.json'
        if object_types is not None:
            import UnityPy
            objects = [{'pathId':str(obj.path_id),'type':obj.type.name,'data':obj.read_typetree()}
                for obj in UnityPy.load(raw).objects if obj.type.name in object_types]
        else:
            if not parsed.exists():
                export_unity(raw,parsed)
            objects = read_json(parsed)['objects']
        source = {'assetPath':paths_by_case[asset_path],'file':physical.pack_res_name,
            'manifest':str(path),'manifestMd5':digest,'offset':bundle.file_offset,'size':len(raw),
            'crc32':bundle.file_crc,'sha256':sha(raw)}
        yield paths_by_case[asset_path],objects,source


def graph_document(root,archive,extractor):
    table = lambda name: read_json(root/'native-tables'/CONFIG/f'{name}.json')['rows']
    behavior = {row['id']:row for row in table('battle_behaviortree')}
    pets = table('pet')
    properties = {row['id']:row for row in table('unit_property')}
    profiles = {str(pet['id']):behavior[properties[pet['propertyId']]['behavior']]
        for pet in pets if pet['propertyId'] in properties and properties[pet['propertyId']]['behavior'] in behavior}
    old_summons=read_json(OLD/'summon-graphs/current-summon-graphs.json')
    summon_paths={row['source']['assetPath'] for row in old_summons['objects']}
    hero_graphs={PREFIX+'Config/Battle/BehaviorTree/ast_behavior_hero_'+key+'.asset' for key in ('main','leave')}
    pet_paths={PREFIX+row['behaviorTree'] for row in profiles.values() if row['behaviorTree']}
    pet_paths.update(row['source']['assetPath'] for row in
        read_json(OLD/'pet-battle-ai-3217420.json')['objects'])
    rows = []
    for asset_path, objects, source in read_live_objects(root,archive,extractor,summon_paths|pet_paths|hero_graphs):
        name=Path(asset_path).stem.lower()
        [row]=[row for row in objects if row['data'].get('m_Name','').lower()==name]
        logical_name = next((obj['data']['m_Name'] for obj in objects
            if obj['data'].get('m_Name','').startswith('d_assets_')),None)
        data=row['data']
        rows.append({**row,'name':data['m_Name'],'source':source,'packageBuild':DEFAULT_BUILD,'logicalName':logical_name,
            'graph':json.loads(data['_serializedGraph']),
            'objectReferenceIds':[str(ref['m_PathID']) for ref in data['_objectReferences']]})
    write_json(root/'supplemental-graphs.json',{'sourceSnapshotId':SNAPSHOT,'dataBuild':BUILD,'objects':rows,'profiles':profiles})
    write_json(root/'summon-graphs.json',{'sourceSnapshotId':SNAPSHOT,
        'objects':[row for row in rows if row['source']['assetPath'] in summon_paths]})


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('scratch',type=Path)
    cli.add_argument('archive',type=Path)
    cli.add_argument('--extractor',type=Path,default=Path(r'C:/Codex/AzPr Extractor'))
    args=cli.parse_args()
    graph_document(args.scratch.resolve(),args.archive.resolve(),args.extractor.resolve())
