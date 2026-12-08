"""从当前原生表生成全部可用角色与固定Boss语义动作目录。"""
import argparse
import json
import sys
from pathlib import Path
from client.playable_roster import compile_playable_roster


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tables', type=Path, default=Path('work/cb3-cn-2302423/tables/Assets'))
    parser.add_argument('--out', type=Path, default=Path('work/cn-all-characters/roster.json'))
    args = parser.parse_args()
    read = lambda path: json.loads(path.read_text(encoding='utf-8-sig'))
    registry = read(Path('src/data/cnPlanningSourceProfiles.json'))
    profile = next(p for p in registry['profiles'] if p['id'] == registry['currentSnapshotId'])
    documents = {name: read(args.tables / 'ResourcesAssets/Config/NewTable' / (name + '.json'))
        for name in ('hero', 'skill', 'skill_level')}
    documents.update({f'lang_{name}': read(args.tables / 'ResourcesLang/chs/Table' / (f'lang_{name}.json'))
        for name in ('hero', 'skill')})
    controls = read(Path('work/cb3-cn-0306/native-controls-2160028-v2/report.json'))
    if str(controls['build']) != profile['mechanicsBuild']:
        raise ValueError('控制数据布局与来源声明不匹配')
    roster = compile_playable_roster(documents, profile, {row['skillId'] for row in controls['records']})
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(roster, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'output': str(args.out), **roster['summary']}, ensure_ascii=False))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
