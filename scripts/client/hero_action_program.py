"""Lower native control occurrences into form-specific, source-preserving action IR.

This is an execution input, not an assertion that every opcode is implemented.
In particular an injection window is not expanded into guessed hit repetitions.
"""
import copy


INJECTION_FIELDS = {
    'ConfigInjectToTargetKeyFrameBehaviorData': ('elementBaseDatas', 'toOwnElementBaseDatas'),
    'ConfigInjectToTargetBehaviorV2Data': ('elementIdDatas', 'toOwnElementDatas'),
    'ConfigInjectToOwnElementBehaviorData': (None, 'elementDataList'),
}


def compile_action_programs(bundle, objects):
    if bundle.get('build') not in ('2160028', '3217420', '35102511') or bundle.get('kind') not in ('cn-hero-intake-bundle', 'cn-pet-intake-bundle'):
        raise ValueError('current actor intake required')
    nodes = {}
    for node in objects:
        key = node['key']
        if key in nodes:
            raise ValueError('duplicate compound object identity')
        nodes[key] = node

    def resolve(refs):
        result = []
        for ref in refs:
            if ref.get('null'):
                continue
            key = ref['assetPath'] + '|' + str(ref['localId'])
            node = nodes.get(key)
            result.append({'sourceKey': key, 'resolved': node is not None,
                'elementId': node['data']['fields'].get('elementConfigId') if node else None,
                'type': node['source']['type'] if node else None})
        return result

    programs = []
    for control in bundle['controls']:
        forms = sorted({f for o in control['rootOccurrences'] for f in o['formIndices']})
        for form in forms:
            instructions = []
            for ordinal, occurrence in enumerate(control['rootOccurrences']):
                if form not in occurrence['formIndices'] or occurrence['trackMuted']:
                    continue
                node = nodes.get(occurrence['sourceKey'])
                if node is None:
                    raise ValueError('missing behavior source: ' + occurrence['sourceKey'])
                fields = node['data']['fields']
                start, end = occurrence['startFrame'], occurrence['endFrame']
                if start != fields.get('startFrame') or end != start + fields.get('frameCount', -1):
                    raise ValueError('behavior occurrence window mismatch')
                instruction = {'ordinal': ordinal, 'sourceKey': occurrence['sourceKey'],
                    'behaviorType': occurrence['type'], 'startFrame': start, 'endFrame': end,
                    'eventFrames': copy.deepcopy(occurrence['eventFrame']),
                    'trackOccurrence': occurrence['trackOccurrence'],
                    'lineOrdinal': occurrence['lineOrdinal'], 'behaviorOrdinal': occurrence['behaviorOrdinal'],
                    'opcode': 'native-behavior', 'fields': copy.deepcopy(fields),
                    'unresolvedFields': copy.deepcopy(node['data'].get('issues', []))}
                mapping = INJECTION_FIELDS.get(occurrence['type'])
                if mapping:
                    instruction['opcode'] = 'inject-window' if mapping[0] else 'inject-own'
                    # Keep source order and duplicates: multiple identical references may be intentional.
                    for side, field in zip(('targetElements', 'ownElements'), mapping):
                        if field and field not in fields:
                            raise ValueError('missing injection field: ' + field)
                        instruction[side] = resolve(fields[field]) if field else []
                    instruction['numericReferences'] = {k: copy.deepcopy(fields[k]) for k in
                        ('elementList', 'elementIds', 'toOwnElements') if fields.get(k)}
                elif occurrence['type'] == 'ConfigCreateBulletBehaviorData':
                    instruction['opcode'] = 'spawn-bullets'
                    instruction['projectileSources'] = copy.deepcopy(control.get('projectileSources', []))
                instructions.append(instruction)
            instructions.sort(key=lambda x: (x['startFrame'], x['ordinal']))
            programs.append({'controlId': control['skillId'], 'formIndex': form,
                'instructions': instructions, 'runtimeReady': False})
    return {'kind': 'cn-native-action-programs', 'build': bundle['build'],
        'ownerKey': bundle['ownerKey'], 'scenarioPolicy': 'stationary-single-target-assumed-hit',
        'frameDomain': 'authored-action-frame', 'programs': programs, 'runtimeReady': False,
        'pending': ['native-opcode-execution', 'resource-and-condition-evaluation',
                    'hit-repeat-and-projectile-scheduling', 'action-clock-and-input-transitions'],
        'summary': {'programCount': len(programs),
            'instructionCount': sum(len(p['instructions']) for p in programs),
            'injectionWindowCount': sum(i['opcode'] == 'inject-window' for p in programs for i in p['instructions'])}}
