"""Install live-only source bundles and audited images."""
import argparse
import json
from pathlib import Path
import shutil

from prepare import BUILD, REPO, SNAPSHOT, sha
from client.semantic import read_json, write_json

DATA = REPO / 'src/data/generated'


def publish(root, archive, visual):
    for owner, folder, pattern, expected in (
        ('character', 'heroes', 'cnCharacterSource_*.json', 24),
        ('pet', 'pets-ai', 'pet-source-[0-9]*.json', 217),
    ):
        target = DATA / f'cn-{owner}-sources' / SNAPSHOT
        target.mkdir(parents=True, exist_ok=True)
        paths = sorted((root / folder).glob(pattern))
        if len(paths) != expected:
            raise ValueError(f'Incomplete {owner} roster: {len(paths)}')
        for path in paths:
            receipt = read_json(path)
            if receipt['sourceSnapshotId'] != SNAPSHOT:
                raise ValueError(f'Mixed source: {path}')
            unit_id = path.stem.split('_')[-1] if owner == 'character' else path.stem.split('-')[-1]
            supplement = root/'summons-live'/f'{"" if owner=="character" else "pet-"}summon-source-{unit_id}.json'
            if supplement.is_file():
                receipt['summonSource'] = read_json(supplement)
                if owner == 'character':
                    sources = [receipt['summonSource'], *receipt['summonSource'].get('enemySources', {}).values()]
                    skills = {row['id']:row for row in [*receipt['sourceTables']['skill'],
                        *(row for source in sources for row in source['skillDefinitions'])]}
                    receipt['sourceTables']['skill'] = list(skills.values())
            if owner == 'character':
                receipt['roster']['evidence'] = ['work/cn-live-35102511/source-manifest.json']
            (target/path.name).write_text(json.dumps(receipt,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8',errors='backslashreplace')

    pairs = [
        (visual/'official_art/tex_icon_hero_get_104001.png', 'characters'),
        (visual/'avatar/tex_hero_head_big_104001.png', 'characters'),
        (visual/'full_art_background/crop_tex_icon_hero_bgfull_104001__z81.png', 'characters'),
        (visual/'kibo_card/tex_pet_kibo_card_kibo_500639.png', 'pets'),
        (archive/'art/pet/tex_icon_pet_500639.png', 'pets'),
        (archive/'art/extra/tex_icon_petskill_500639_01.png', 'pets'),
    ]
    for suffix in ('086', '148', '164'):
        for kind in ('soulessences', 'soulessenceb', 'soulessence_face'):
            pairs.append((archive/f'art/souls/tex_icon_{kind}_104001_{suffix}.png','loadout'))
    if read_json(visual.parent/'sources.json')['packageVersion']!=BUILD:
        raise ValueError('Official art export source build differs')
    visual_receipts={item['file']:item for item in read_json(visual.parent/'images.json')}
    art_receipts={item['output']:item for item in read_json(archive/'art/export.json')['images']}
    assets = []
    for path, kind in pairs:
        raw = path.read_bytes()
        if not raw.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError(f'Unexpected image format: {path}')
        receipt=(visual_receipts[path.relative_to(visual).as_posix()] if path.is_relative_to(visual)
            else art_receipts[path.relative_to(archive/'art').as_posix()])
        checksum=sha(raw)
        if receipt['sha256']!=checksum:
            raise ValueError(f'Official art hash disagrees with its export receipt: {path}')
        asset = Path('assets') / BUILD / kind / path.name
        target = REPO / 'public' / asset
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, target)
        assets.append({'path':asset.as_posix(),'authoredName':path.name,'bytes':len(raw),'sha256':checksum,
            'sourceAssetPath':receipt.get('sourceAssetPath',receipt.get('source_asset')),
            'sourceBundleCrc32':receipt.get('sourceBundleCrc32',receipt.get('bundle_crc32'))})
    write_json(REPO/'src/data'/f'cn{BUILD}OfficialAssets.json',
        {'sourceSnapshotId':SNAPSHOT,'dataBuild':BUILD,'assets':assets})
    print(f'24 heroes, 217 pets, {len(assets)} official images')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scratch',type=Path)
    parser.add_argument('archive',type=Path)
    parser.add_argument('visual',type=Path)
    args = parser.parse_args()
    publish(args.scratch.resolve(),args.archive.resolve(),args.visual.resolve())
