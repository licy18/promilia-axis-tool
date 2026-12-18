"""Re-extract live collision bodies and certify fixed pet mounts."""
import argparse
from pathlib import Path

from prepare import BUILD, CONFIG, REPO, SNAPSHOT
from catalogs import compact
from graphs import PREFIX, read_live_objects
from pet_pose import prove_mount_fixed, read_clips, read_mount
from client.semantic import read_json

DATA=REPO/'src/data'


def point_in_parent(point, transform):
    p=[point[axis]*transform['m_LocalScale'][axis] for axis in 'xyz']
    q=transform['m_LocalRotation']
    u=[q[axis] for axis in 'xyz']
    def cross(a,b):return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
    once=cross(u,p)
    twice=cross(u,once)
    return {axis:transform['m_LocalPosition'][axis]+p[i]+2*(q['w']*once[i]+twice[i]) for i,axis in enumerate('xyz')}


def derive(root,archive,extractor):
    def table(name): return read_json(root/'native-tables'/CONFIG/f'{name}.json')['rows']
    units={row['id']:row for row in table('unit')}
    pets={row['id']:row for row in table('pet')}
    panel=read_json(DATA/'generated/cn3217420PetContactCapsules.json')['unitCapsules']
    fixed=read_json(DATA/'cn3217420FixedBossBulletBody.json')
    pet_ids={int(path.stem.rsplit('-',1)[1]) for path in (root/'pets-ai').glob('pet-source-[0-9]*.json')}
    tracked={pets[id_]['unitId'] for id_ in pet_ids}
    paths_by_unit={uid:PREFIX+units[uid]['model'].split(',')[0] for uid in (tracked | set(map(int,panel))) if uid in units and units[uid]['model']}
    want=set(paths_by_unit.values())|{fixed['prefab']['assetPath']}
    old_anchors=read_json(DATA/'generated/cn3217420PetFixedAreaAnchors.json')['anchorsByPet']
    playables={}
    for key in old_anchors:
        unit=units[pets[int(key)]['unitId']]
        [path]=[PREFIX+item for item in unit['animatorConfig'].split(',')
            if item.lower().startswith('config/playableconfig/world/')]
        playables[key]=path
    want.update(playables.values())

    model_records={}
    sources={}
    for path,objects,source in read_live_objects(root,archive,extractor,want,
            object_types={'CapsuleCollider','Transform','GameObject','MonoBehaviour','Animator'},allow_missing=True):
        sources[path]=source
        model_records[path]=objects

    capsules={}
    for uid,path in sorted(paths_by_unit.items()):
        old=panel.get(str(uid))
        rows=[obj for obj in model_records.get(path,[]) if obj['type']=='CapsuleCollider'
            and obj['data'].get('m_Enabled') and not obj['data']['m_IsTrigger']]
        preferred=[row for row in rows if old and row['pathId']==old['colliderId']]
        if not preferred:
            entities={obj['pathId']:obj['data'] for obj in model_records.get(path,[]) if obj['type']=='GameObject'}
            preferred=[row for row in rows if entities.get(str(row['data']['m_GameObject']['m_PathID']),{}).get('m_Layer')==7]
        if len(preferred)!=1: continue
        [row]=preferred
        data=row['data']
        capsules[uid]={'assetPath':path,'colliderId':row['pathId'],'center':data['m_Center'],
            'radius':data['m_Radius'],'height':data['m_Height'],'axis':data['m_Direction']}
    compact(DATA/'generated'/f'cn{BUILD}PetContactCapsules.json',{'build':BUILD,'sourceSnapshotId':SNAPSHOT,
        'unitCapsules':capsules,'unboundUnitIds':sorted(set(paths_by_unit)-capsules.keys())})

    anchors,provisional,gaps={},[],{}
    for key,entries in old_anchors.items():
        for entry in entries:
            pet=read_json(root/'pets-ai'/f'pet-source-{key}.json')
            instructions={(row['controlId'],row['program']['formIndex'],step['sourceKey'],step['startFrame'])
                for row in [*pet['controls'],*pet['alternateForms']] for step in row['program']['instructions']}
            try:
                if any((line['controlId'],line['formIndex'],line['sourceKey'],line['frame']) not in instructions
                    for line in entry['shooterSources']): raise ValueError('Unbound live launch instruction')
                unit=units[pet['pet']['unitId']]
                if unit['modelScale']!='1|1|1':raise ValueError('Live launch bone requires model scaling')
                prefab=paths_by_unit[unit['id']]
                playable=playables[key]
                position,paths=read_mount(model_records[prefab],entry['boneName'])
                clips=read_clips(model_records[playable],entry['animationStates'])
                provisional.append((key,entry,position,paths,clips,[sources[prefab],sources[playable]]))
            except (KeyError,ValueError) as error:
                gaps[key]=str(error)
    clips_by_path={path:(objects,source) for path,objects,source in read_live_objects(root,archive,extractor,
        {clip for _,_,_,_,clips,_ in provisional for clip in clips},object_types={'AnimationClip'},allow_missing=True)}
    for key,entry,position,paths,clips,evidence in provisional:
        if any(clip not in clips_by_path or not prove_mount_fixed(clips_by_path[clip][0],paths) for clip in clips):
            gaps[key]='A live clip has no static launch bone proof'
            continue
        anchors.setdefault(key,[]).append({**entry,'boneLocalPosition':position,
            'assetEvidence':[*evidence,*(clips_by_path[clip][1] for clip in clips)]})
    compact(DATA/'generated'/f'cn{BUILD}PetFixedAreaAnchors.json',{'build':BUILD,'sourceSnapshotId':SNAPSHOT,
        'anchorsByPet':anchors,'unboundPetIds':sorted(int(key) for key in set(old_anchors)-anchors.keys()),'gaps':gaps})

    boss_path=fixed['prefab']['assetPath']
    objects={row['pathId']:row for row in model_records[boss_path]}
    poses=[]
    for record in fixed['capsules']:
        collider=objects[record['localId']]
        callback=objects[record['callbackLocalId']]
        values=collider['data']
        if (collider['type']!='CapsuleCollider' or callback['type']!='MonoBehaviour' or
                collider['data']['m_GameObject']!=callback['data']['m_GameObject']):
            raise ValueError('Cannot verify live enemy capsule callback')
        poses.append({'localId':collider['pathId'],'callbackLocalId':callback['pathId'],
            'center':values['m_Center'],'radius':values['m_Radius'],'height':values['m_Height'],'axis':values['m_Direction']})
    boss=next(row for row in table('enemy') if row['id']==fixed['enemyId'])
    boss_unit=units[boss['unitId']]
    [scale]=set(map(float,boss_unit['modelScale'].split('|')))
    result={'kind':fixed['kind'],'sourceSnapshotId':SNAPSHOT,'dataBuild':BUILD,'enemyId':boss['id'],'name':fixed['name'],
        'modelScale':scale,'capsules':poses,'prefab':sources[boss_path]}
    location=fixed['hitPoint']
    current=location['localId']
    point={axis:0.0 for axis in 'xyz'}
    seen=set()
    while current!=location['modelRootId']:
        item=objects.get(current)
        if not item or item['type']!='Transform' or current in seen or item['data']['m_Father']['m_FileID']!=0:
            raise ValueError('Cannot resolve the live fixed Boss hit point to the model root')
        seen.add(current)
        point=point_in_parent(point,item['data'])
        current=str(item['data']['m_Father']['m_PathID'])
    result['hitPoint']={**location,'localPosition':point}
    compact(DATA/f'cn{BUILD}FixedBossBulletBody.json',result)
    print(f'{len(capsules)} live pet capsules, {len(anchors)} proved pet anchors, {len(poses)} boss capsules')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scratch',type=Path)
    parser.add_argument('archive',type=Path)
    parser.add_argument('--extractor',type=Path,default=Path(r'C:/Codex/AzPr Extractor'))
    args=parser.parse_args()
    derive(args.scratch.resolve(),args.archive.resolve(),args.extractor.resolve())
