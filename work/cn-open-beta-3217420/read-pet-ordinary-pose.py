"""Read the current companion prefab, authored root motion and launch bone tracks."""

import argparse
import json
import math
import sys
import zlib
from pathlib import Path


def compile_root_contact_capsules(rows):
    def fixed_capsule(collider):
        if (collider['type'] != 'CapsuleCollider' or collider['isTrigger'] or collider['direction'] != 1
            or collider['radius'] <= 0 or collider['height'] < collider['radius'] * 2 - 1e-6):
            return None
        center, radius, height = dict(collider['center']), collider['radius'], collider['height']
        for transform in reversed(collider['transformPath']):
            scales = list(transform['scale'].values())
            if (len(scales) != 3 or len(set(scales)) != 1 or not math.isfinite(scales[0]) or scales[0] <= 0
                or transform['rotation'] != {'x': 0, 'y': 0, 'z': 0, 'w': 1}):
                return None
            scale = scales[0]
            center = {axis: transform['position'][axis] + scale * center[axis] for axis in ('x', 'y', 'z')}
            radius *= scale
            height *= scale
        return {'colliderId': collider['pathId'], 'center': center, 'radius': radius, 'height': height}

    catalogue = {}
    for row in rows:
        scale = [float(value) for value in row['modelScale'].split('|')]
        if len(scale) != 3 or not math.isfinite(scale[0]) or scale[0] <= 0 or len(set(scale)) != 1:
            continue
        # BulletData.CollectCollisionLayer includes both the ordinary entity
        # layer and its precise pose collider. Use the prefab pose for the
        # declared fixed-scene bodies and retain the root capsule separately.
        bodies = [c for c in row['colliders'] if c['layer'] in (7, 9, 26, 31)]
        roots = [c for c in bodies if c['layer'] == 7 and not c['transformPath']]
        if len(roots) != 1:
            continue
        capsule = fixed_capsule(roots[0])
        additional = [fixed_capsule(c) for c in bodies if c is not roots[0]]
        if capsule is None or any(c is None for c in additional):
            continue
        evidence = {'assetPath': row['source']['assetPath'], **capsule}
        if additional:
            evidence['additionalCapsules'] = additional
        if row['modelScale'] != '1|1|1':
            evidence['modelScale'] = row['modelScale']
        unit_id = row['unitId']
        if unit_id in catalogue and catalogue[unit_id] != evidence:
            raise ValueError(f'Default Pet collider authority conflicts on unit {unit_id}')
        catalogue[unit_id] = evidence
    return catalogue


def compile_launch_motion(row):
    clips = []
    for state in row['states']:
        motion = state['rootMotion']
        if not math.isfinite(motion['duration']) or motion['duration'] <= 0:
            raise ValueError(f"{state['name']} lacks a usable clip duration")
        if any(curve['range'] or curve['maxAbsSlope']
               for key, curve in state['rootCurves'].items() if key.startswith('rotateCurve')):
            raise ValueError(f"{state['name']} requires authored root rotation")
        curves = {}
        for axis in 'xyz' if motion['hasPositionRecord'] else '':
            curve = motion[f'positionCurve{axis.upper()}']
            keys = [{'time': key['time'], 'value': key['value'], 'inTangent': key['inSlope'],
                'outTangent': key['outSlope'], 'weightedMode': key['weightedMode']} for key in curve['m_Curve']]
            if (curve['m_PreInfinity'] != 2 or curve['m_PostInfinity'] != 2 or
                any(key['weightedMode'] or not all(map(math.isfinite, key.values())) for key in keys) or
                any(a['time'] >= b['time'] for a, b in zip(keys, keys[1:]))):
                raise ValueError(f"{state['name']} requires unsupported root interpolation")
            # Match the runtime JSON representation of Unity's signed zero.
            keys = [{name: 0 if value == 0 else value for name, value in key.items()} for key in keys]
            curves[axis] = {'preWrapMode': {'rawValue': 8}, 'postWrapMode': {'rawValue': 8}, 'keys': keys}
        clips.append({'name': state['name'], 'duration': motion['duration'], 'loop': bool(motion['loop']),
            'rootMotionId': state['rootMotionId'], 'assetPath': state['clip'], 'positionCurves': curves,
            **({} if motion['hasPositionRecord'] else {'hasPositionRecord': False})})
    selected = ('build', 'petId', 'unitId', 'boneName', 'boneLocalPosition', 'animationStates',
        'shooterSources', 'prefabSource', 'playableSource')
    return {**{key: row[key] for key in selected if key in row},
        'rootScale': 1, 'rootScaleSource': 'RootMotionController.offsetValue initializer', 'clips': clips}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--intake', type=Path, required=True)
    parser.add_argument('--extractor', type=Path, required=True)
    parser.add_argument('--unity-version', required=True)
    parser.add_argument('--pet-id', type=int)
    parser.add_argument('--bone')
    parser.add_argument('--states', nargs='+')
    parser.add_argument('--battle-ai', action='store_true', help='Read the distinct behavior tree assets for combat Pets')
    parser.add_argument('--collider-refs', action='store_true', help='Read model collider anchors for the default battle Pet prefabs')
    parser.add_argument('--contact-catalogue', type=Path, help='Export the supported root capsules for the simulator')
    parser.add_argument('--fixed-field-anchors', type=Path, help='Export local attachment anchors proven constant in the fixed field reference')
    parser.add_argument('--requests', type=Path, help='Read current prefab and animation sources for a batch of projectile poses or collider references')
    parser.add_argument('--animation-root-curves', action='store_true',
        help='Export serialized root curves for requested animation states, including moving roots')
    parser.add_argument('--launch-motion-catalogue', type=Path,
        help='Compile supported root curves and verified fixed launch bones in the same batch')
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    if args.animation_root_curves and (not args.requests or args.fixed_field_anchors or args.battle_ai or args.collider_refs):
        parser.error('--animation-root-curves requires a batch of animation requests')
    if args.launch_motion_catalogue and not args.animation_root_curves:
        parser.error('--launch-motion-catalogue requires --animation-root-curves')

    extractor = args.extractor.resolve()
    sys.path[:0] = [str(extractor / 'scripts'),
        str(extractor / 'tools/AzPrCharacterViewer_Unified/LocalRestorationCompiler/compiler/backend')]
    from export_mmap_tables import Strings
    from parse_yooasset_manifest import parse_manifest
    from standardize_unity_archive_bundles import configure_unitypy
    import UnityPy

    configure_unitypy()
    UnityPy.config.FALLBACK_UNITY_VERSION = args.unity_version
    intake = json.loads(args.intake.read_text(encoding='utf-8'))
    build = intake['dataBuild']
    requests = json.loads(args.requests.read_text(encoding='utf-8')) if args.requests else None
    if requests is not None and requests['dataBuild'] != build:
        raise ValueError('Pet pose requests must use the current installed build')
    source_root = Path(intake['source']).resolve()
    delivery_root = Path(intake['vstring']['receipt']).parent
    verification = json.loads((delivery_root / 'verification.json').read_text(encoding='utf-8'))
    if verification['packageVersion'] != build or not verification['sha256AndJsonReadbackPassed']:
        raise ValueError('Pet and Unit rows must come from the installed build')
    table_dir = delivery_root / 'delivery/ResourcesAssets/Config/NewTable'
    pets = [row for row in json.loads((table_dir / 'pet.json').read_text(encoding='utf-8'))['rows']
        if row['isBattle'] and row['petStayType'] == 1]

    [manifest] = [Path(record['manifest']) for record in intake['packages'] if record['name'] == 'default_package']
    index = parse_manifest(manifest, resolve_pack_ids=set())
    if index['header']['package_version'] != build or index['validation_errors']:
        raise ValueError('Playable and prefab must come from the current default package')
    strings = Strings(Path(intake['vstring']['path']).read_bytes())
    assets, asset_records = {}, {}
    for asset in index['assets']:
        name = strings.get(asset.asset_path_key)
        if name:
            assets.setdefault(name.lower(), []).append((name, index['bundles'][asset.bundle_id]))
            asset_records.setdefault(name.lower(), []).append(asset)

    def open_slices(slices):
        records = parse_manifest(manifest, resolve_pack_ids={bundle.pack_res_id for _, bundle in slices.values()})
        if records['source'] != index['source'] or records['validation_errors']:
            raise ValueError('The installed manifest changed during asset reading')
        for path, (name, bundle) in slices.items():
            pack = records['pack_res'][bundle.pack_res_id]
            physical = Path(pack.pack_res_name).resolve()
            if not physical.is_relative_to(source_root) or bundle.file_offset + bundle.file_size > pack.file_size:
                raise ValueError(f'Invalid installed slice for {name}')
            with physical.open('rb') as stream:
                stream.seek(bundle.file_offset)
                data = stream.read(bundle.file_size)
            if len(data) != bundle.file_size or zlib.crc32(data) != bundle.file_crc:
                raise ValueError(f'Slice disagrees with the manifest for {name}')
            yield path, UnityPy.load(data), {'assetPath': name, 'file': str(physical),
                'offset': bundle.file_offset, 'size': len(data), 'crc32': bundle.file_crc}

    def open_assets(paths):
        slices = {}
        for path in paths:
            [slices[path]] = assets[path.lower()]
        return open_slices(slices)

    if args.collider_refs:
        units = {row['id']: row for row in json.loads((table_dir / 'unit.json').read_text(encoding='utf-8'))['rows']}
        by_prefab, gaps = {}, []
        requested_pet_ids = {row['petId'] for row in requests['requests']} if requests is not None else None
        for pet in pets:
            if args.pet_id is not None and pet['id'] != args.pet_id:
                continue
            if requested_pet_ids is not None and pet['id'] not in requested_pet_ids:
                continue
            unit = units.get(pet['unitId'])
            if not unit or not unit['model']:
                gaps.append({'petId': pet['id'], 'issue': 'Missing default model row'})
                continue
            prefab = 'Assets/ResourcesAssets/' + unit['model'].split(',')[0]
            if len(assets.get(prefab.lower(), [])) != 1:
                gaps.append({'petId': pet['id'], 'issue': f'Default model source is not unique: {prefab}'})
                continue
            by_prefab.setdefault(prefab, []).append((pet, unit))

        rows = []
        for prefab, env, source in open_assets(by_prefab):
            try:
                asset = next(obj for path, obj in env.container.items() if path.lower() == prefab.lower())
                root_go_id = asset.path_id
                if asset.type.name != 'GameObject':
                    raise ValueError('Default prefab container does not select a GameObject')
                game_objects = {o.path_id: o.read_typetree() for o in env.objects if o.type.name == 'GameObject'}
                transforms = {o.path_id: o.read_typetree() for o in env.objects if o.type.name == 'Transform'}
                roots = [key for key, t in transforms.items() if t['m_GameObject']['m_PathID'] == root_go_id]
                if len(roots) != 1:
                    raise ValueError('Default prefab root transform is not unique')
                children = {roots[0]}
                pending = [roots[0]]
                while pending:
                    parent = pending.pop()
                    for child in transforms[parent]['m_Children']:
                        identity = child['m_PathID']
                        if child['m_FileID'] != 0 or identity not in transforms:
                            raise ValueError('Default prefab has an unresolved transform child')
                        if identity not in children:
                            children.add(identity)
                            pending.append(identity)
                owns = {transforms[t]['m_GameObject']['m_PathID']: t for t in children}
                colliders = []
                for obj in env.objects:
                    if not obj.type.name.endswith('Collider'):
                        continue
                    record = obj.read_typetree()
                    go = record['m_GameObject']['m_PathID']
                    if go not in owns:
                        continue
                    identity, parents = owns[go], []
                    while identity != roots[0]:
                        tr = transforms[identity]
                        parents.append({'name': game_objects[tr['m_GameObject']['m_PathID']]['m_Name'],
                            'position': tr['m_LocalPosition'], 'rotation': tr['m_LocalRotation'], 'scale': tr['m_LocalScale']})
                        identity = tr['m_Father']['m_PathID']
                    colliders.append({'pathId': str(obj.path_id), 'type': obj.type.name,
                        'isTrigger': bool(record['m_IsTrigger']), 'enabled': bool(record['m_Enabled']),
                        'layer': game_objects[go]['m_Layer'], 'transformPath': parents[::-1],
                        **({key[2:].lower(): record[key] for key in ('m_Center', 'm_Radius', 'm_Height', 'm_Direction')}
                            if obj.type.name == 'CapsuleCollider' else {})})
            except (ValueError, KeyError, StopIteration) as error:
                gaps.extend({'petId': pet['id'], 'issue': f'{prefab}: {error}'} for pet, _ in by_prefab[prefab])
                continue
            rows.extend({'petId': pet['id'], 'unitId': unit['id'], 'source': source, 'modelScale': unit['modelScale'],
                'petModelScale': unit['petModelScale'], 'colliders': colliders} for pet, unit in by_prefab[prefab])
        args.out.write_text(json.dumps({'build': build, 'models': rows, 'gaps': gaps}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        if args.contact_catalogue:
            args.contact_catalogue.write_text(json.dumps({'build': build, 'unitCapsules': compile_root_contact_capsules(rows)}, ensure_ascii=False,
                separators=(',', ':')) + '\n', encoding='utf-8')
        print(json.dumps({'build': build, 'models': len(rows), 'gaps': len(gaps), 'capsules': sum(
            col['type'] == 'CapsuleCollider' for row in rows for col in row['colliders'])}, ensure_ascii=False))
        return

    if args.battle_ai:
        properties = {row['id']: row for row in json.loads((table_dir / 'unit_property.json').read_text(encoding='utf-8'))['rows']}
        behavior = {row['id']: row for row in json.loads((table_dir / 'battle_behaviortree.json').read_text(encoding='utf-8'))['rows']}
        profiles = {pet['id']: behavior.get(properties.get(pet['propertyId'], {}).get('behavior')) for pet in pets}
        logical_names = sorted({row['behaviorTree'] for row in profiles.values() if row and row['behaviorTree']})
        object_rows, dependencies, pending = [], set(), set()

        def graph_record(obj, source):
            if obj.type.name != 'MonoBehaviour':
                return None
            record = obj.read_typetree()
            if '_serializedGraph' not in record:
                return None
            graph = json.loads(record['_serializedGraph'])
            refs = [str(ref['m_PathID']) for ref in record['_objectReferences']]
            pending.update(int(path_id) for path_id in refs if path_id != '0')
            return {'source': source, 'pathId': str(obj.path_id), 'name': record.get('m_Name'),
                'graph': graph, 'objectReferenceIds': refs}

        for path, env, source in open_assets('Assets/ResourcesAssets/' + name for name in logical_names):
            [asset] = asset_records[path.lower()]
            dependencies.update(index['asset_depend_pool'][asset.depend_start:asset.depend_start + asset.depend_count])
            object_rows.extend(record for obj in env.objects if (record := graph_record(obj, source)))
        reverse_assets = {asset.bundle_id: strings.get(asset.asset_path_key) for asset in index['assets'] if asset.bundle_id in dependencies}
        candidates = {}
        for bundle_id, env, source in open_slices({bundle_id: (reverse_assets.get(bundle_id) or f'bundle:{bundle_id}',
                index['bundles'][bundle_id]) for bundle_id in sorted(dependencies)}):
            for obj in env.objects:
                if obj.type.name == 'MonoBehaviour':
                    candidates.setdefault(obj.path_id, []).append((obj, {**source, 'bundleId': bundle_id}))
        resolved = {int(row['pathId']) for row in object_rows}
        scanned = set(resolved)
        while pending - scanned:
            path_id = min(pending - scanned)
            scanned.add(path_id)
            matches = candidates.get(path_id, [])
            if len(matches) == 1 and (record := graph_record(*matches[0])):
                object_rows.append(record)
                resolved.add(path_id)
        args.out.write_text(json.dumps({'dataBuild': build, 'profiles': profiles, 'objects': object_rows,
            'otherOrUnresolvedReferences': [str(path_id) for path_id in sorted(pending - resolved)]},
            ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(json.dumps({'dataBuild': build, 'graphs': len(logical_names), 'objects': len(object_rows)}, ensure_ascii=False))
        return

    units = json.loads((table_dir / 'unit.json').read_text(encoding='utf-8'))['rows']

    def require_one(values, description):
        if len(values) != 1:
            raise ValueError(f'{description} expected one source, found {len(values)}')
        return values[0]

    def read_pose(pet_id, bone_name, state_names, fixed_field=False, root_curves=False):
        pet = require_one([row for row in pets if row['id'] == pet_id], f'Pet {pet_id}')
        unit = require_one([row for row in units if row['id'] == pet['unitId']], f'Unit {pet["unitId"]}')
        prefab = 'Assets/ResourcesAssets/' + unit['model'].split(',')[0]
        playable = require_one(['Assets/ResourcesAssets/' + name for name in unit['animatorConfig'].split(',')
            if name.lower().startswith('config/playableconfig/world/')], 'World playable configuration')

        selected = {path: (bundle, receipt) for path, bundle, receipt in open_assets((prefab, playable))}
        prefab_env, prefab_source = selected[prefab]
        if bone_name is not None:
            if unit['modelScale'] != '1|1|1' or not fixed_field and unit['petModelScale'] not in ('1|1|1', '0|0|0'):
                raise ValueError(f'Launch bone needs runtime model scale ({unit["modelScale"]} / {unit["petModelScale"]})')
            game_objects = {o.path_id: o.read_typetree()['m_Name'] for o in prefab_env.objects if o.type.name == 'GameObject'}
            transforms = {o.path_id: o.read_typetree() for o in prefab_env.objects if o.type.name == 'Transform'}
            bone_id, bone = require_one([(key, t) for key, t in transforms.items()
                if game_objects[t['m_GameObject']['m_PathID']] == bone_name], f'Launch bone {bone_name}')
            animators = [o.read_typetree() for o in prefab_env.objects if o.type.name == 'Animator']
            chain = [bone]
            seen = {bone_id}
            while True:
                link = chain[-1]['m_Father']
                parent_id = link['m_PathID']
                if link['m_FileID'] != 0 or parent_id not in transforms or parent_id in seen:
                    raise ValueError(f'Launch bone {bone_name} lacks a local animator ancestor')
                parent = transforms[parent_id]
                nearest = [animator for animator in animators if animator['m_GameObject'] == parent['m_GameObject']]
                if nearest:
                    require_one(nearest, 'Launch bone ancestor animator')
                    break
                chain.append(parent)
                seen.add(parent_id)
            names = [game_objects[transform['m_GameObject']['m_PathID']] for transform in reversed(chain)]
            bone_paths = {'/'.join(names[:index + 1]) for index in range(len(names))}
            transforms_are_translations = all(transform['m_LocalRotation'] == {'x': 0, 'y': 0, 'z': 0, 'w': 1}
                and transform['m_LocalScale'] == {'x': 1, 'y': 1, 'z': 1} for transform in chain)
            bone_position = {axis: sum(transform['m_LocalPosition'][axis] for transform in chain) for axis in 'xyz'}

        playable_env, playable_source = selected[playable]
        playable_asset = require_one([tree for o in playable_env.objects
            if o.type.name == 'MonoBehaviour' and 'referenceClips' in (tree := o.read_typetree())], 'World playable asset')
        objects = {row['rid']: row['data'] for row in playable_asset['references']['RefIds'] if 'data' in row}
        states = []
        for name in state_names:
            state_id, state = require_one([(key, value) for key, value in objects.items() if value.get('stateName') == name], f'State {name}')
            motion_id = state['motion']['rid']
            motion = objects[motion_id]
            root_id = motion['rootMotion']['rid']
            root = objects[root_id]
            [group] = [row for row in playable_asset['referenceClips']
                if row['referenceId'] == motion['referenceClipGroup']['referenceId']]
            clip = group['clipPaths'][motion['referenceClipGroup']['clipIndex']]
            curves = {}
            # RootMotion only samples the declared tracks. Euler rotation
            # uses XYZ, and DeltaRotation exits before sampling when disabled.
            root_axes = []
            if not fixed_field or root_curves:
                if root['hasPositionRecord']:
                    root_axes.extend(f'positionCurve{axis}' for axis in 'XYZ')
                if root['hasRotateRecord']:
                    root_axes.extend(f'rotateCurve{axis}' for axis in ('XYZW' if root['useQuaternion'] else 'XYZ'))
            for key in root_axes:
                knots = root[key]['m_Curve']
                values = [knot['value'] for knot in knots]
                slopes = [knot[field] for knot in knots for field in ('inSlope', 'outSlope')]
                if not values or not all(math.isfinite(value) for value in values + slopes):
                    nonfinite = sum(not math.isfinite(value) for value in values + slopes)
                    raise ValueError(f"{name} has an unresolved baked root curve {key} "
                        f"(keys={len(knots)}, nonfinite={nonfinite}, "
                        f"positionRecord={root['hasPositionRecord']}, rotationRecord={root['hasRotateRecord']})")
                curves[key] = {'keys': len(knots), 'range': max(values) - min(values),
                    'maxAbsSlope': max(map(abs, slopes))}
                if not root_curves and (curves[key]['range'] > 1e-6 or curves[key]['maxAbsSlope'] > 1e-6):
                    raise ValueError(f'{name} moves during the fixed companion reference')
            evidence = {'name': name, 'stateId': str(state_id), 'clip': clip, 'rootCurves': curves}
            if root_curves:
                evidence.update({'motionId': str(motion_id), 'rootMotionId': str(root_id), 'rootMotion': root})
            states.append(evidence)

        clips = {}
        for path, env, source in open_assets(dict.fromkeys(row['clip'] for row in states)):
            [(clip_id, clip)] = [(o.path_id, o.read_typetree()) for o in env.objects if o.type.name == 'AnimationClip']
            bindings = clip['m_ClipBindingConstant']['genericBindings']
            if bone_name is not None and (
                {zlib.crc32(path.encode('utf-8')) for path in bone_paths} & {binding['path'] for binding in bindings} or any(
                    curve.get('path') in bone_paths for key in ('m_PositionCurves', 'm_RotationCurves', 'm_EulerCurves',
                        'm_ScaleCurves', 'm_FloatCurves', 'm_PPtrCurves') for curve in clip.get(key, []))):
                raise ValueError(f'{path} animates the launch bone')
            clips[path] = {**source, 'pathId': str(clip_id), 'sampleRate': clip['m_SampleRate'], 'bindings': len(bindings)}

        if bone_name is not None and not transforms_are_translations:
            raise ValueError(f'Launch bone {"/".join(names)} needs a rotation or scale binding')

        output = {'kind': 'cn-pet-authored-animation-root-curves' if root_curves else 'cn-pet-fixed-field-local-anchor' if fixed_field else (
            'cn-pet-fixed-reference-pose' if bone_name is not None else 'cn-pet-constant-animation-root'), 'build': build,
            'manifest': str(manifest), 'unityVersion': args.unity_version, 'petId': pet['id'],
            'unitId': unit['id'], 'sourcePrefab': Path(prefab).stem, 'boneName': bone_name,
            'animationStates': state_names,
            **({'boneLocalPosition': bone_position, 'bonePathId': str(bone_id), 'bonePath': '/'.join(names),
                    **({'fixedBoneInAnimatorFrame': True} if fixed_field else {'fixedRootAndBoneDuringCast': True})}
                if bone_name is not None else {**({} if root_curves else {'constantAnimationRoot': True}), 'skillMotionBound': False}),
            'prefabSource': prefab_source, 'playableSource': playable_source,
            'states': [{**row, 'clipSource': clips[row['clip']]} for row in states]}
        return output

    if requests is not None:
        poses, roots, gaps = [], [], []
        launch_motion = []
        for request in requests['requests']:
            if args.fixed_field_anchors and request['boneName'] is None:
                continue
            try:
                if args.animation_root_curves:
                    bone = request['boneName'] if args.launch_motion_catalogue else None
                    pose = read_pose(request['petId'], bone, request['animationStates'],
                        fixed_field=bool(args.launch_motion_catalogue and bone), root_curves=True)
                    source = {**pose, 'requestedLaunchBone': request['boneName'], 'shooterSources': request['shooterSources']}
                    roots.append(source)
                    if args.launch_motion_catalogue:
                        launch_motion.append(compile_launch_motion(source))
                    continue
                pose = read_pose(request['petId'], request['boneName'], request['animationStates'], bool(args.fixed_field_anchors))
            except (ValueError, KeyError, IndexError, TypeError) as error:
                gaps.append({**request, 'issue': str(error)})
                continue
            (poses if request['boneName'] is not None else roots).append({**pose, 'shooterSources': request['shooterSources']})
        output = {'kind': 'cn-pet-fixed-reference-poses', 'build': build, 'poses': poses, 'animationRoots': roots, 'gaps': gaps}
        if args.animation_root_curves:
            output['kind'] = 'cn-pet-authored-animation-root-curve-sources'
        if args.launch_motion_catalogue:
            args.launch_motion_catalogue.write_text(json.dumps({'build': build, 'launches': launch_motion, 'gaps': gaps},
                ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n', encoding='utf-8')
        if args.fixed_field_anchors:
            by_pet = {}
            for pose in poses:
                by_pet.setdefault(pose['petId'], []).append({key: pose[key] for key in (
                    'unitId', 'boneName', 'boneLocalPosition', 'fixedBoneInAnimatorFrame', 'animationStates', 'shooterSources')})
            args.fixed_field_anchors.write_text(json.dumps({'build': build, 'anchorsByPet': by_pet}, ensure_ascii=False,
                separators=(',', ':')) + '\n', encoding='utf-8')
            output['kind'] = 'cn-pet-fixed-field-local-anchors'
        print(json.dumps({'build': build, 'poses': len(poses), 'animationRoots': len(roots), 'gaps': len(gaps), 'output': str(args.out)}))
    else:
        if args.pet_id is None or not args.bone or not args.states:
            parser.error('A pose requires --pet-id, --bone and --states')
        output = read_pose(args.pet_id, args.bone, args.states)
        print(json.dumps({'petId': args.pet_id, 'build': build, 'bone': args.bone,
            'clips': len(output['states']), 'output': str(args.out)}, ensure_ascii=False))
    args.out.write_text(json.dumps(output, ensure_ascii=False, indent=2, allow_nan=not args.animation_root_curves) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
