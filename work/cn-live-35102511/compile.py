"""Run the existing native action compiler on verified Wave 1A inputs."""
import argparse
from pathlib import Path
import sys

from prepare import BUILD, CONFIG, DEFAULT_BUILD, HERE, OLD, REPO, module, verify_slice
from client.semantic import read_json, write_json


def main(root, mode):
    builder = module('owner_compiler', OLD / 'compile-input-programs.py')
    intake_path = root / 'intake.json'
    tables = root / 'native-tables'
    default = root / 'default-objects.json'
    original_read = builder.read_json

    def read_input(path):
        if path == root / 'verification.json':
            return {'packageVersion':BUILD,'sha256AndJsonReadbackPassed':True}
        path = Path(path)
        if path.is_relative_to(root / 'delivery'):
            return original_read(tables / 'Assets' / path.relative_to(root / 'delivery'))
        return original_read(path)

    def global_config(path, roster, config):
        raw = read_json(path)
        [row] = [obj for obj in raw['objects'] if obj['assetPath'].endswith('/ast_globalbattleconfig.asset')]
        if not config['sliceVerified'] or config['build'] != BUILD or raw['build'] != BUILD or row['packageBuild'] != DEFAULT_BUILD:
            raise ValueError('Mixed raw/default global config')
        source = row['source']
        verify_slice(source['file'],source['offset'],source['size'],source['crc32'])
        return row

    builder.read_json = read_input
    builder.read_global_battle_config = global_config
    load_compiler = builder.load_compiler

    def load_versioned_compiler(name):
        compiler = load_compiler(name)
        if name == 'client-summoned-items':
            collect = compiler.collect_enemy_attribute_source
            compiler.collect_enemy_attribute_source = lambda enemy, prop, unused: collect(enemy, prop, tables / CONFIG)
        return compiler

    builder.load_compiler = load_versioned_compiler
    intake = read_json(intake_path)
    receipt = root/'verified-tables.json'
    write_json(receipt,{'packageVersion':BUILD,'sourceManifest':str(HERE/'source-manifest.json')})
    intake['vstring']['receipt'] = str(receipt)
    intake_path = root/'compiler-intake.json'
    write_json(intake_path,intake)
    common = ['compile-input-programs.py','--intake',str(intake_path),'--native-tables',str(tables),'--layout',str(root/'layout.json')]
    if mode == 'heroes':
        weak = root/'weak-point'
        if not weak.is_dir():
            sys.argv = [*common,'--out',str(weak),'--weak-point-config',str(default)]
            builder.main()
        source = read_json(weak/'weak-point-source.json')
        source['packageBuild'] = DEFAULT_BUILD
        last = read_json(root/'player-data/cnCharacterCultivationCatalog.json')
        cultivation = builder.load_compiler('client-all-character-cultivation')
        write_json(root/'player-data/cnWeakBreakReference.json', cultivation.weak_break_reference(
            last,cultivation.weak_point_element_reference(source)))
        output = root/'heroes'
        sys.argv = [*common,'--out',str(output),'--expand-owners']
    elif mode == 'pets':
        requested = sorted({int(path.stem.removeprefix('pet-source-')) for path in
            (REPO/'src/data/generated/cn-pet-sources/cn-pc-3217420-planning').glob('pet-source-*.json')} | {500639})
        if len(requested)!=217:
            raise ValueError('Historical pet roster changed')
        sys.argv = [*common,'--out',str(root/'pets-ai'),'--pet-batch','--pet-joint-strike','--pet-field-config',str(default),
            '--pet-ai-graphs',str(root/'supplemental-graphs.json'),
            *sum((['--pet-id',str(id_)] for id_ in requested),[])]
    elif mode == 'summons':
        pet_ids=sorted(path.stem.rsplit('-',1)[1] for path in (root/'pets-ai').glob('pet-source-[0-9]*.json'))
        sys.argv = [*common,'--out',str(root/'summons-live'),'--summon-graphs',str(root/'summon-graphs.json'),
            '--hero-sources',str(root/'heroes'),'--summon-pet-sources',str(root/'pets-ai'),
            *sum((['--pet-id',id_] for id_ in pet_ids),[]),
            *sum((['--summon-actor',str(id_)] for id_ in (101014,107002,108002)),[])]
    elif mode == 'loadout':
        sys.argv = [*common,'--out',str(root/'loadout'),'--loadout-roots',str(root/'loadout-roots.json')]
    builder.main()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--scratch',type=Path,required=True)
    parser.add_argument('mode',choices=['heroes','pets','loadout','summons'])
    args=parser.parse_args()
    main(args.scratch.resolve(),args.mode)

