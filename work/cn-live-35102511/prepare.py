"""Prepare verified 35102511 compiler inputs from effective local client receipts."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import sys
import zlib

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
OLD = REPO / 'work/cn-open-beta-3217420'
BUILD = '35102511'
DEFAULT_BUILD = '35089360'
SNAPSHOT = 'cn-pc-35102511-planning'
CONFIG = Path('Assets/ResourcesAssets/Config/NewTable')
LANG = Path('Assets/ResourcesLang/chs/Table')
sys.path.insert(0, str(REPO / 'scripts'))
from client.azur_objects import AzurObjects
from client.intake import configure_unity, export_unity
from client.mmap_tables import VStrings, native_table_directories, parse_fixed_lrgb
from client.playable_roster import compile_playable_roster
from client.semantic import read_json, write_json
from client.skill_text import compile_skill_texts


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify_slice(path, offset, size, crc):
    with Path(path).open('rb') as stream:
        stream.seek(offset)
        raw = stream.read(size)
    if len(raw) != size or zlib.crc32(raw) != crc:
        raise ValueError(f'Slice no longer matches receipt: {path}@{offset}')
    return raw


def prepare(research, archive, out, extractor):
    native = module('live_table_extractor', extractor / 'work/cn-pc-3217420-text-tables/export.py')
    intake = read_json(research / 'combat/report.json')
    profile = next(p for p in read_json(REPO / 'src/data/cnPlanningSourceProfiles.json')['profiles'] if p['id'] == SNAPSHOT)
    packages = {row['name']: row['build'] for row in intake['packages']}
    if packages != profile['packageBuilds'] or intake['dataBuild'] != BUILD:
        raise ValueError('Mixed package receipt')
    tbl_receipt = read_json(archive / 'tables-summary.json')['sources']
    if [row['packageVersion'] for row in tbl_receipt] != [BUILD, BUILD]:
        raise ValueError('Mixed raw tables')
    strings_data = (archive / 'new-pool.bin').read_bytes()
    row = tbl_receipt[1]
    raw = verify_slice(row['physicalPath'], row['offset'], row['size'], int(row['crc32'], 16))
    payload = native.decode(raw)
    if sha(raw) != row['sha256'] or sha(payload) != row['decodedSha256'] or sha(strings_data) != tbl_receipt[0]['decodedSha256']:
        raise ValueError('Raw or decoded digest mismatch')
    for source in tbl_receipt:
        if sha(Path(source['manifest']['path']).read_bytes()) != source['manifest']['sha256']:
            raise ValueError('Table manifest no longer matches receipt')
    graph_info = next(row for row in intake['decoded'] if row['assetPath'].endswith('/azurconfig.bytes'))
    graph_blob = Path(graph_info['output']).read_bytes()
    if sha(graph_blob) != 'fcfb0f9bd45ade3213f4b73d6c23c7e6297323bffd407606dba284185bb36102':
        raise ValueError('Unexpected AzurConfig content')

    tables = out / 'native-tables'
    asset_rows = read_json(research / 'assets.json')
    docs = {}
    language = {'hero', 'skill', 'skill_level', 'accessory', 'accessory_set', 'accessory_quality',
        'soulessence', 'skill_entry', 'battle_info', 'pet', 'enemy', 'dungeon', 'abbys_buff', 'abbys_buff_group'}
    config = {'enemy','dungeon','dungeon_statuschange','abbys_level','abbys_buff','abbys_buff_group',
        'abbys_mode','abbys_time','pet_dna','pet_dna_type','pet_dnalink','pet_level','pet_skill','template_difficulty',
        'battlefield_item','battle_behaviortree','hero_favorability_info','pet_learningenum','pet_talent_upgrade',
        'skillsub_attrup','pet_favorability','home_totem','home_building','pet_hobby','pet_attributeinheritance',
        'iconography_level','iconography_type','enemy_pack','world_enemy_group','element_type','game'}
    language.update(('pet_learningenum','pet_dna','pet_dna_type','home_totem','home_building',
        'pet_favorability','abbys_level'))
    config.update(path.stem for path in (OLD/'native-tables'/CONFIG).glob('*.json'))
    for source in ('cn3217420CultivationCatalog', 'cn3217420LoadoutCatalog'):
        config.update(read_json(REPO / 'src/data' / f'{source}.json')['tables'])
    data = payload[4120:]
    strings = VStrings(strings_data[4120:])
    directories = native_table_directories(data)
    config_index = {entry['name']:entry for entry in directories['config']}
    def raw_rows(name):
        src = config_index[name]
        offset = src['offset'] + 4
        return parse_fixed_lrgb(data[offset:offset + src['length']],strings)['rows']
    rotating_floor_ids = {int(lid) for season in raw_rows('abbys_time') for lid in str(season['level']).split('|') if lid}
    abyss_rooms = {int(room_id) for floor in raw_rows('abbys_level')
        if floor['mode'] in (1,2) or floor['id'] in rotating_floor_ids for room_id in floor['dungeonId'].split('|')}
    config.update(f"worldmap_{row['groupId']+6121}" for row in raw_rows('dungeon') if row['id'] in abyss_rooms)
    for entries, names, base, locale in [
        (directories['config'], config, CONFIG, None),
        (directories['languages']['chs'], language, LANG, 'chs'),
    ]:
        missing = names - {entry['name'] for entry in entries}
        # Some coverage tables have no localized counterpart; require actual
        # text tables used by the compiler, with optional evidence separately.
        if missing - ({'abbys_buff_group', 'dungeon'} if locale else set()):
            raise ValueError(f'Tables missing: {sorted(missing)}')
        for entry in entries:
            name = entry['name']
            if name not in names:
                continue
            key = f'lang_{name}' if locale else name
            offset = entry['offset'] + 4
            doc = parse_fixed_lrgb(data[offset:offset + entry['length']], strings)
            doc['source'] = {'build': BUILD, 'table': name, 'directory': 'native-table-data',
                'language': locale, 'physicalOffset': entry['offset'] + 4120,
                'container': row['decodedSha256'], 'strings': tbl_receipt[0]['decodedSha256']}
            write_json(tables / base / f'{key}.json', doc)
            docs[key] = doc

    graph = AzurObjects(graph_blob, strings)
    layout = read_json(research / 'layout.json')
    if layout['build'] != BUILD:
        raise ValueError('Mixed native layout')
    import re
    controls = {}
    for item in graph.by_key.values():
        if item['type'] != 'ConfigSkillControlConfig' or item['localId'] != 0:
            continue
        path = strings.get(item['assetPathId'])
        match = re.search(r'/skill_control_([1-9]\d*)\.asset$', path or '', re.IGNORECASE)
        if not match:
            continue
        pointer = graph.read(item['pointer'] + layout['types']['ConfigSkillControlConfig']['skillControlData']['offset'], '<I')[0]
        fields = layout['types']['ConfigSkillControlData']
        sid = graph.read(pointer + fields['skillId']['offset'], '<i')[0]
        fps = graph.read(pointer + fields['framePerSecond']['offset'], '<i')[0]
        if match[1] == str(sid) and fps > 0:
            controls.setdefault(sid, []).append({'assetPath': path, 'localId': str(item['localId']),
                'configPointer':item['pointer'], 'controlPointer':pointer, 'fps':fps})
    profile = {**profile, 'controlLookup': {'policy': 'indexed-native-control-asset',
        'evidence':'ConfigSkillControlConfig.skillControlData; ConfigSkillControlData.skillId'}}
    roster = compile_playable_roster(docs, profile, {sid for sid, entries in controls.items() if len(entries) == 1})
    if len(roster['characters']) != 24:
        raise ValueError('Expected 24 playable characters')
    roster['defaultCharacterId'] = 101010
    write_json(tables/'roster.json',roster)
    write_json(tables/'input-controls.json', {str(a['skillId']): controls.get(a['skillId'], [])
        for hero in roster['characters'] for a in hero['actions']})
    write_json(tables/'skill-texts.json',compile_skill_texts(tables))
    write_json(out/'layout.json', layout)
    write_json(out/'intake.json', intake)

    configure_unity(read_json(REPO/'scripts/client/profiles/cn-0306-format.json'))
    default_objects = []
    for asset in asset_rows:
        raw = verify_slice(asset['path'], asset['offset'], asset['length'], asset['crc'])
        if sha(raw) != asset['sha']:
            raise ValueError('Default package slice digest mismatch')
        asset_name = Path(asset['name']).stem
        output = out / f'{asset_name}.json'
        export_unity(raw, output)
        objects = read_json(output)['objects']
        matches = [obj for obj in objects if obj['data'].get('m_Name', '').lower() == asset_name.lower()]
        if len(matches) != 1:
            raise ValueError(f'Ambiguous default package object: {asset_name}')
        obj = matches[0]
        default_objects.append({**obj, 'assetPath':asset['name'].lower(), 'packageBuild':DEFAULT_BUILD,
            'source':{'file':asset['path'],'offset':asset['offset'],'size':asset['length'],'crc32':asset['crc']}})
        if asset_name.lower() == 'ast_elementformulaconfig':
            write_json(out/'native-formula-objects.json', read_json(output))
            write_json(out/'native-formula-source.json', {'build':BUILD, 'packageBuild':DEFAULT_BUILD,
                'formulaCount':len(obj['data']['array']), 'source':asset})
    write_json(out/'default-objects.json', {'build':BUILD, 'objects':default_objects})

    data_dir = out / 'player-data'
    cultivation = module('live_cultivation', REPO/'scripts/client-all-character-cultivation.py')
    original = sys.argv
    try:
        sys.argv = ['client-all-character-cultivation.py','--tables',str(tables/CONFIG),
            '--roster',str(tables/'roster.json'),'--out-dir',str(data_dir)]
        cultivation.main()
    finally:
        sys.argv = original
    manifest = {'sourceSnapshotId':SNAPSHOT, 'dataBuild':BUILD, 'mechanicsBuild':BUILD, 'packageBuilds':packages,
        'packages':intake['packages'],'tableData':row['decodedSha256'],'vstring':tbl_receipt[0]['decodedSha256'],
        'azurConfig':sha(graph_blob),'defaultAssets':asset_rows, 'managedLayoutSha256':sha((research/'layout.json').read_bytes()),
        'characters':len(roster['characters'])}
    write_json(HERE/'source-manifest.json', manifest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--research', type=Path, required=True)
    parser.add_argument('--archive', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--extractor', type=Path, default=Path(r'C:/Codex/AzPr Extractor'))
    args = parser.parse_args()
    prepare(args.research.resolve(), args.archive.resolve(), args.out.resolve(), args.extractor.resolve())



