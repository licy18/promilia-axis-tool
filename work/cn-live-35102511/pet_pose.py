"""Read fixed launch bones from current prefab, playable and clip records."""
import zlib


def unique(rows, what):
    if len(rows)!=1: raise ValueError(f'{what} has {len(rows)} candidates')
    return rows[0]


def read_mount(prefab, bone_name):
    names={obj['pathId']:obj['data']['m_Name'] for obj in prefab if obj['type']=='GameObject'}
    transforms={obj['pathId']:obj['data'] for obj in prefab if obj['type']=='Transform'}
    animators={str(obj['data']['m_GameObject']['m_PathID']) for obj in prefab if obj['type']=='Animator'}
    def owner(transform):return str(transform['m_GameObject']['m_PathID'])
    node=unique([key for key,transform in transforms.items() if names.get(owner(transform))==bone_name],bone_name)
    chain=[]
    seen=set()
    while node not in seen:
        seen.add(node)
        transform=transforms[node]
        if owner(transform) in animators: break
        if transform['m_LocalRotation']!={'x':0,'y':0,'z':0,'w':1} or transform['m_LocalScale']!={'x':1,'y':1,'z':1}:
            raise ValueError(f'{bone_name} needs a scale or rotation binding')
        chain.append(transform)
        parent=transform['m_Father']
        node=str(parent['m_PathID'])
        if parent['m_FileID']!=0 or node not in transforms:
            raise ValueError(f'{bone_name} has no local animator')
    else:
        raise ValueError(f'{bone_name} has a cyclic transform path')
    prefix=[names[owner(t)] for t in reversed(chain)]
    paths={'/'.join(prefix[:i+1]) for i in range(len(prefix))}
    position={axis:sum(t['m_LocalPosition'][axis] for t in chain) for axis in 'xyz'}
    return position,paths


def read_clips(playable,state_names):
    config=unique([obj['data'] for obj in playable if 'referenceClips' in obj['data']],'World playable')
    objects={row['rid']:row['data'] for row in config['references']['RefIds'] if 'data' in row}
    paths=[]
    for name in state_names:
        state=unique([value for value in objects.values() if value.get('stateName')==name],name)
        motion=objects[state['motion']['rid']]
        ref=motion['referenceClipGroup']
        group=unique([row for row in config['referenceClips'] if row['referenceId']==ref['referenceId']],name)
        paths.append(group['clipPaths'][ref['clipIndex']])
    return paths


def prove_mount_fixed(objects,bone_paths):
    [clip]=[row['data'] for row in objects if row['type']=='AnimationClip']
    hashes={zlib.crc32(path.encode('utf8')) for path in bone_paths}
    if any(row['path'] in hashes for row in clip['m_ClipBindingConstant']['genericBindings']):
        return False
    return not any(row.get('path') in bone_paths for key in ('m_PositionCurves','m_RotationCurves','m_EulerCurves',
        'm_ScaleCurves','m_FloatCurves','m_PPtrCurves') for row in clip.get(key,[]))
