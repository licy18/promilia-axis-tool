"""从源对象编译动作候选。只导出声明，不将静态帧冒充已验证的运行时语义。"""
from __future__ import annotations

from collections import Counter, deque


# 类型名来自当前 MonoScript；这些是数据形状解释器，不是二测数值/ID 规则。
EVENT_KINDS = {
    'EventBridgeBehaviorData': 'input-window',
    'CreateBulletBehaviorData': 'projectile-spawn',
    'InjectToOwnElementBehaviorData': 'element-injection',
    'GameplayBehaviorData': 'gameplay-event',
    'AnimationBehaviorData': 'animation',
    'AudioBehaviorData': 'audio',
    'EffectBehaviorData': 'visual-effect',
    'SpecialStateBehaviorData': 'special-state',
    'BoardCastBehaviorData': 'broadcast',
}

COMMON_FIELDS = {'m_GameObject', 'm_Enabled', 'm_Script', 'm_Name'}


def integer(value):
    return isinstance(value, int) and not isinstance(value, bool)


def scalar_refs(value, names, path=''):
    if isinstance(value, dict):
        for key, child in value.items():
            current = f'{path}/{key}'
            if key in names and integer(child) and child > 0:
                yield key, child, current
            elif isinstance(child, (dict, list)):
                yield from scalar_refs(child, names, current)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from scalar_refs(child, names, f'{path}/{index}')


def compile_control(graph, control_id, max_closure=4096, summon_skills=None):
    keys = graph.controls.get(control_id, [])
    result = {'controlSkillId': control_id, 'status': 'candidate', 'runtimeReady': False,
              'forms': [], 'issues': [], 'dependencyFiles': [], 'missingObjects': [], 'missingSymbols': []}
    if len(keys) != 1 or keys[0] in graph.conflicts:
        result['issues'].append({'code': 'control-missing' if not keys else 'control-ambiguous', 'objects': keys})
        return result
    root = keys[0]
    data = graph.get(root)
    control = data.get('skillControlData', {})
    fps = control.get('framePerSecond')
    players = control.get('skillPlayers')
    deps, missing = set(graph.meta[root]['sources']), set()
    result.update(source=graph.locator(root), frameRate=fps,
                  controlSettings={k: v for k, v in control.items() if k != 'skillPlayers'},
                  scriptType=graph.script_type(root))
    if not isinstance(players, list) or not integer(fps) or fps <= 0:
        result['issues'].append({'code': 'control-layout-unrecognized'})
        result['dependencyFiles'] = sorted(deps)
        return result
    root_script = graph.meta[root].get('script')
    if root_script in graph.meta:
        deps.update(graph.meta[root_script]['sources'])
    else:
        missing.add(root_script)
    for index, player in enumerate(players):
        form = {'id': f'{control_id}:{index}', 'controlSkillId': control_id, 'subSkillIndex': index,
                'playerSkillId': player.get('skillId'), 'frameRate': fps,
                'timelineLengths': player.get('frameCountDict', []),
                'selection': 'requires-entry-or-transition-condition',
                'playerSettings': {k: v for k, v in player.items() if k not in ('skillTrackDatas', 'skillTrackDataPaths')},
                'events': [], 'transitions': [], 'inputWindows': [], 'issues': [], 'mechanicObjects': [],
                'preloadResources': [], 'summons': [],
                'capabilities': {'inspect': True, 'draftTimeline': False, 'simulate': False, 'clientCompared': False},
                'effectiveOccupancyFrames': None, 'damage': None}
        result['forms'].append(form)
        maps = data.get('skillResourceMaps', [])
        if index < len(maps):
            resource_map = maps[index]
            for ei in range(len(resource_map.get('elements', []))):
                path = f'/skillResourceMaps/{index}/elements/{ei}'
                target = graph.reference(root, path)
                form['preloadResources'].append({'kind': 'element', 'objects': [target] if target else [],
                                                'source': graph.locator(root, path), 'activation': 'preload-only'})
            for ei, eid in enumerate(resource_map.get('bulletElements', [])):
                targets = graph.elements.get(eid, [])
                form['preloadResources'].append({'kind': 'bullet-element', 'elementConfigId': eid,
                    'objects': targets, 'source': graph.locator(root, f'/skillResourceMaps/{index}/bulletElements/{ei}'),
                    'activation': 'preload-only', 'impactFrame': None})
                if not targets:
                    result['missingSymbols'].append({'kind': 'element', 'id': eid})
            for item in form['preloadResources']:
                for target in item['objects']:
                    if target in graph.meta:
                        deps.update(graph.meta[target]['sources'])
                    else:
                        missing.add(target)
        lengths = player.get('frameCountDict', [])
        form['capabilities']['draftTimeline'] = bool(lengths) and all(
            integer(x.get('frameCount')) and x['frameCount'] >= 0 for x in lengths)
        refs = player.get('skillTrackDatas', [])
        if not isinstance(refs, list):
            form['issues'].append({'code': 'track-layout-unrecognized'})
            continue
        if player.get('skillTrackDataPaths'):
            form['issues'].append({'code': 'external-track-paths-unresolved', 'paths': player['skillTrackDataPaths']})
        active_roots = set()
        for ti in range(len(refs)):
            field = f'/skillControlData/skillPlayers/{index}/skillTrackDatas/{ti}'
            track_key = graph.reference(root, field)
            track = graph.get(track_key)
            if track is None:
                form['issues'].append({'code': 'track-reference-unresolved', 'source': field, 'target': track_key})
                missing.add(track_key)
                continue
            deps.update(graph.meta[track_key]['sources'])
            # Muted tracks remain recorded but never become executable candidates.
            if track.get('mute') or track.get('m_Enabled') == 0:
                form.setdefault('mutedTracks', []).append(graph.locator(track_key))
                continue
            for wi, window in enumerate(track.get('behaviorlineControl', [])):
                start, end = window.get('startFrame'), window.get('endFrame')
                if not integer(start) or not integer(end) or end < start:
                    form['issues'].append({'code': 'invalid-timeline-window', 'source': graph.locator(track_key), 'index': wi})
                    continue
                for bi, _ in enumerate(window.get('behaviorList', [])):
                    refpath = f'/behaviorlineControl/{wi}/behaviorList/{bi}'
                    behavior_key = graph.reference(track_key, refpath)
                    behavior = graph.get(behavior_key)
                    if behavior is None:
                        form['issues'].append({'code': 'behavior-reference-unresolved', 'source': graph.locator(track_key, refpath),
                                               'target': behavior_key})
                        missing.add(behavior_key)
                        continue
                    deps.update(graph.meta[behavior_key]['sources'])
                    if behavior.get('m_Enabled') == 0:
                        form.setdefault('disabledBehaviors', []).append(graph.locator(behavior_key))
                        continue
                    active_roots.add(behavior_key)
                    script = graph.script_type(behavior_key)
                    cls = script['class'] if script else None
                    event = {'id': f'{form["id"]}:{ti}:{wi}:{bi}', 'source': graph.locator(behavior_key),
                             'trackSource': graph.locator(track_key, f'/behaviorlineControl/{wi}'),
                             'scriptType': script, 'kind': EVENT_KINDS.get(cls, 'uninterpreted'),
                             'frame': start, 'endFrame': end, 'eventFrames': window.get('eventFrame', []),
                             'behaviorFrame': behavior.get('startFrame'), 'behaviorFrameCount': behavior.get('frameCount'),
                             'sourceOrder': [ti, wi, bi],
                             'activation': {'track': {k: v for k, v in track.items() if k not in
                                             COMMON_FIELDS | {'behaviorlineControl'}},
                                            'window': {k: v for k, v in window.items() if k not in
                                             {'behaviorList', 'color', 'trackName', 'name'}}},
                             'payload': {k: v for k, v in behavior.items() if k not in COMMON_FIELDS},
                             'runtimeReady': False}
                    if behavior.get('startFrame') != start:
                        event['timingStatus'] = 'window-behavior-frame-difference'
                    else:
                        event['timingStatus'] = 'source-declared-frame'
                    form['events'].append(event)
                    if cls == 'EventBridgeBehaviorData':
                        allows = {k: v for k, v in behavior.items() if k.startswith('allow')}
                        form['inputWindows'].append({'startFrame': start, 'endFrame': end, 'allows': allows,
                            'bridge': behavior.get('bridge'), 'type': behavior.get('type'),
                            'sourceEvent': event['id'], 'semantics': 'source-declared-unverified'})
                        target = behavior.get('skillId')
                        if integer(target) and target > 0:
                            target_index = behavior.get('skillIndex')
                            form['transitions'].append({'targetControlSkillId': target, 'targetSubSkillIndex': target_index,
                                'startFrame': start, 'endFrame': end, 'sourceEvent': event['id'],
                                'condition': {k: v for k, v in behavior.items() if k not in COMMON_FIELDS},
                                'reachability': 'conditional-candidate', 'runtimeReady': False})
                    elif cls == 'CreateBulletBehaviorData':
                        event['projectiles'] = [{'bulletId': value, 'field': p,
                            'objects': graph.bullets.get(value, []), 'impactFrame': None}
                            for _, value, p in scalar_refs(behavior, {'bulletId'})]
                        for item in event['projectiles']:
                            if len(item['objects']) == 1:
                                active_roots.add(item['objects'][0])
                            else:
                                form['issues'].append({'code': 'bullet-reference-unresolved', 'bulletId': item['bulletId']})
                                result['missingSymbols'].append({'kind': 'bullet', 'id': item['bulletId']})
        # Source ordering is preserved when frames are equal. Client tie-breaking remains unverified.
        form['events'].sort(key=lambda event: (event['frame'], event['sourceOrder']))
        closure, issues, files, absent = mechanic_closure(graph, active_roots, max_closure)
        form['mechanicObjects'] = closure
        for obj in closure:
            cls = (obj.get('scriptType') or {}).get('class')
            node = graph.get(obj['source']['object'])
            if cls == 'TSwitchSkillIndexElementParams':
                target, sub = node.get('skillID'), node.get('subSkillIndex')
                if integer(target) and target > 0 and integer(sub) and sub >= 0:
                    form['transitions'].append({'targetControlSkillId': target, 'targetSubSkillIndex': sub,
                        'startFrame': None, 'endFrame': None, 'sourceObject': obj['source'],
                        'condition': {k: v for k, v in node.items() if k not in COMMON_FIELDS},
                        'reachability': 'element-conditional-candidate', 'runtimeReady': False})
                else:
                    form['issues'].append({'code': 'dynamic-skill-switch-unresolved', 'source': obj['source'],
                                           'skillSlot': node.get('skillSlot')})
            if cls in ('TSummonElementParams', 'SummonBehaviorData'):
                unit = node.get('summonUnitId')
                rows = (summon_skills or {}).get(unit, [])
                form['summons'].append({'unitId': unit, 'source': obj['source'], 'skillDeclarations': rows,
                                       'executor': 'summoned-entity', 'activationFrame': None, 'runtimeReady': False})
                if not rows:
                    form['issues'].append({'code': 'summon-skill-table-unresolved', 'unitId': unit, 'source': obj['source']})
        form['issues'].extend(issues)
        deps.update(files)
        missing.update(absent)
    result['dependencyFiles'] = sorted(deps)
    result['missingObjects'] = sorted(x for x in missing if x)
    return result


def mechanic_closure(graph, roots, limit):
    pending, visited, files, absent, issues = deque(sorted(roots)), set(), set(), set(), []
    objects = []
    while pending and len(visited) < limit:
        key = pending.popleft()
        if key in visited:
            continue
        visited.add(key)
        data = graph.get(key)
        if data is None:
            absent.add(key)
            issues.append({'code': 'mechanic-reference-unresolved', 'object': key})
            continue
        files.update(graph.meta[key]['sources'])
        script_key = graph.meta[key].get('script')
        if script_key in graph.meta:
            files.update(graph.meta[script_key]['sources'])
        elif script_key:
            absent.add(script_key)
            issues.append({'code': 'script-reference-unresolved', 'object': key, 'script': script_key})
        objects.append({'source': graph.locator(key), 'scriptType': graph.script_type(key),
                        'name': data.get('m_Name'), 'elementId': data.get('elementConfigId', data.get('elementId', data.get('id'))),
                        'bulletId': data.get('bulletId'), 'runtimeReady': False})
        for link in graph.links(key):
            if link['path'] in ('/m_Script', '/m_GameObject'):
                continue
            if link['error']:
                issues.append({'code': link['error'], 'object': key, 'field': link['path']})
            elif link['target'] not in visited:
                pending.append(link['target'])
    if pending:
        issues.append({'code': 'mechanic-closure-limit', 'limit': limit})
    return objects, issues, files, absent


def owner_reachability(owner, controls):
    """容器/条件可达仅作为候选，不把多形态的第一个 player 默认为真。"""
    pending = deque()
    roots = set()
    missing = []
    for entry in owner['entries']:
        entry_forms = []
        for control_id in entry['controlSkillIds']:
            control = controls.get(control_id)
            if not control or not control['forms']:
                missing.append({'skillId': entry['skillId'], 'controlSkillId': control_id,
                                'reason': 'control-missing-or-unrecognized'})
            else:
                entry_forms.extend(form['id'] for form in control['forms'])
        entry['candidateForms'] = entry_forms
        # backup/passive/duel entries are inventory only, not public input roots.
        if entry['scope'] == 'input-candidate':
            pending.extend(entry_forms)
            roots.update(entry_forms)
    forms = {form['id']: form for control in controls.values() for form in control['forms']}
    visited, edges, dangling = set(), [], []
    while pending:
        current = pending.popleft()
        if current in visited:
            continue
        visited.add(current)
        for edge in forms.get(current, {}).get('transitions', []):
            target = f'{edge["targetControlSkillId"]}:{edge["targetSubSkillIndex"]}'
            item = {'from': current, 'to': target, **edge}
            if target in forms:
                edges.append(item)
                pending.append(target)
            else:
                dangling.append(item)
    # Cycle detection uses graph traversal, not exponential path enumeration.
    adjacency = {}
    for edge in edges:
        adjacency.setdefault(edge['from'], []).append(edge['to'])
    cyclic = []
    colors = {}
    for root in sorted(visited):
        if colors.get(root):
            continue
        stack = [(root, False)]
        while stack:
            node, closing = stack.pop()
            if closing:
                colors[node] = 2
                continue
            if colors.get(node):
                continue
            colors[node] = 1
            stack.append((node, True))
            for target in adjacency.get(node, []):
                if colors.get(target) == 1:
                    cyclic.append({'from': node, 'to': target})
                elif not colors.get(target):
                    stack.append((target, False))
    owner['graph'] = {'entryForms': sorted(roots), 'conditionalReachableForms': sorted(visited),
                      'transitions': edges, 'cycles': cyclic, 'danglingTransitions': dangling,
                      'missingControls': missing, 'semantics': 'candidate-reachability-not-client-executability'}
    summon_dependencies = []
    for current in sorted(visited):
        for summon in forms[current].get('summons', []):
            summon_dependencies.append({'from': current, **summon})
    owner['graph']['summonDependencies'] = summon_dependencies
    return owner


def mechanism_tasks(controls, owners):
    groups = {}
    owners_by_form = {}
    for owner in owners:
        for fid in owner['graph']['conditionalReachableForms']:
            owners_by_form.setdefault(fid, set()).add(owner['key'])
        for entry in owner['entries']:
            for fid in entry['candidateForms']:
                owners_by_form.setdefault(fid, set()).add(owner['key'])
    for control in controls.values():
        for form in control['forms']:
            for obj in form['mechanicObjects']:
                script = obj.get('scriptType')
                typ = f'{script.get("namespace")}.{script.get("class")}' if script else 'unresolved-script'
                group = groups.setdefault(typ, {'type': script, 'forms': set(), 'owners': set(), 'objects': set(),
                                                'exampleSources': [], 'status': 'implementation-review-required'})
                group['forms'].add(form['id'])
                group['owners'].update(owners_by_form.get(form['id'], []))
                key = obj['source']['object']
                if key not in group['objects'] and len(group['exampleSources']) < 3:
                    group['exampleSources'].append(obj['source'])
                group['objects'].add(key)
    result = []
    for name, group in groups.items():
        result.append({'key': name, **group, 'forms': sorted(group['forms']), 'owners': sorted(group['owners']),
                       'objectCount': len(group['objects'])})
        del result[-1]['objects']
    return sorted(result, key=lambda row: (-len(row['owners']), -len(row['forms']), row['key']))
