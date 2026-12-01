"""当前原生可用角色、语义输入和来源绑定；名单本身不宣称可执行。"""
import copy


INPUT_KINDS = {
    1: ('normal-attack', '普攻', 1),
    2: ('charged-attack', '重击', 2),
    3: ('star-skill', '星鸣技', 3),
    4: ('ultimate', '星决技', 4),
    203: ('entry', '入场技', 203),
}


def compile_playable_roster(documents, profile, control_ids):
    """Use hero.isUsable and exact row/slot joins, preserving every gap."""
    required = ('hero', 'skill', 'skill_level', 'lang_hero', 'lang_skill')
    if any(name not in documents for name in required):
        raise ValueError('缺少当前角色、技能或语言原表')
    content_reuse = profile.get('contentReuse')
    source_build = content_reuse['baselineDataBuild'] if content_reuse else profile['dataBuild']
    control_lookup = profile.get('controlLookup', {'policy': 'native-skill-id-definition', 'methodRva': '0x1CA6BD0'})
    for name in required:
        source = documents[name].get('source', {})
        if source.get('directory') != 'native-table-data' or str(source.get('build')) != source_build:
            raise ValueError('角色目录必须来自声明的同一原生内容缓存')
    indexes = {}
    for name in ('hero', 'skill', 'lang_hero', 'lang_skill'):
        rows = documents[name]['rows']
        indexes[name] = {str(row['id']): row for row in rows}
        if len(indexes[name]) != len(rows):
            raise ValueError('原生表主键重复：' + name)
    levels = {}
    level_row_ids = set()
    for row in documents['skill_level']['rows']:
        if row['id'] in level_row_ids:
            raise ValueError('技能等级原生行身份重复')
        level_row_ids.add(row['id'])
        key = (row['skillId'], row['level'])
        levels.setdefault(key, []).append(row)

    def text(table, key):
        row = indexes[table].get(str(key))
        return row.get('value') if row else None

    characters, excluded = [], []
    for row_index, hero in enumerate(documents['hero']['rows']):
        if hero.get('isUsable') != 1:
            excluded.append({'characterId': hero['id'], 'reason': 'hero-isUsable-not-1'})
            continue
        hero_id = hero['id']
        issues, slots = [], {}
        for index, token in enumerate(filter(None, hero.get('skillList', '').split('|'))):
            pair = token.split('#')
            if len(pair) != 2 or not all(part.isdecimal() for part in pair):
                raise ValueError(f'角色{hero_id}输入槽语法无法解析：{token}')
            slot, skill_id = map(int, pair)
            if slot in slots:
                raise ValueError(f'角色{hero_id}输入槽重复：{slot}')
            slots[slot] = (skill_id, index)
        actions = []
        for slot, (kind, standard_name, input_type) in INPUT_KINDS.items():
            binding = (hero.get('attackSkill'), None) if slot == 1 else slots.get(slot)
            if binding is None:
                if slot != 203:
                    issues.append({'kind': 'missing-input-slot', 'slot': slot})
                continue
            skill_id, token_index = binding
            definition, candidates = indexes['skill'].get(str(skill_id)), levels.get((skill_id, 1), [])
            if not skill_id or definition is None or not candidates:
                issues.append({'kind': 'missing-input-skill', 'slot': slot, 'skillId': skill_id})
                continue
            if len(candidates) != 1:
                issues.append({'kind': 'ambiguous-input-level', 'slot': slot, 'skillId': skill_id,
                    'sourceRowIds': [row['id'] for row in candidates]})
                continue
            level = candidates[0]
            # Default appearance/grade input definitions follow Native
            # LoadSkill's direct ID lookup, not the legacy level column.
            control_id = skill_id
            name = text('lang_skill', definition['name'])
            if not name:
                issues.append({'kind': 'missing-skill-name', 'skillId': skill_id, 'languageId': definition['name']})
            if control_id not in control_ids:
                issues.append({'kind': 'missing-input-control', 'skillId': skill_id, 'controlId': control_id})
            actions.append({'skillId': skill_id, 'controlId': control_id, 'name': name or standard_name,
                'actionKind': kind, 'standardName': standard_name, 'inputType': input_type,
                'icon': definition.get('icon') or definition.get('battleSkillIcon') or None,
                'origin': {'kind': 'hero-entry', 'field': 'attackSkill' if slot == 1 else 'skillList',
                    'slot': slot, 'tokenIndex': token_index,
                    'scope': 'conditional-entry-candidate' if slot == 203 else 'input-candidate'},
                'sourceLevelRowId': level['id'], 'planningDurationFrames': 30,
                'controlLookup': {**control_lookup, 'legacySubSkillId': level['subSkillId']},
                'evidence': f'hero[{hero_id}];skill[{skill_id}];skill_level[{level["id"]}];lang_skill[{definition["name"]}]'})
        name = text('lang_hero', hero['name'])
        if not name:
            issues.append({'kind': 'missing-hero-name', 'languageId': hero['name']})
        system = [int(token) for token in hero.get('skillSystem', '').split('|') if token]
        characters.append({'ownerKey': f'hero:{hero_id}', 'characterId': hero_id, 'name': name or str(hero_id),
            'nativeRowIndex': row_index, 'isCollect': hero.get('isCollect'), 'elementId': hero.get('element'),
            'subElementId': hero.get('subElement'),
            'professionId': hero.get('position'), 'weaponType': hero.get('weaponType'), 'unitId': hero.get('unitId'),
            'actions': actions, 'skillSystem': system,
            'secondPassive': {'policy': 'uniformly-unwired', 'skillId': system[5] if len(system) > 5 else None},
            'deferredInputs': [{'slot': slot, 'skillId': skill_id, 'reason': 'counter-or-movement-outside-current-scene'}
                for slot, (skill_id, _) in slots.items() if slot not in INPUT_KINDS],
            'issues': issues, 'runtimeStatus': 'not-compiled'})
    return {'schemaVersion': 1, 'kind': 'cn-native-playable-roster', 'sourceSnapshotId': profile['id'],
        'dataBuild': profile['dataBuild'], 'mechanicsBuild': profile['mechanicsBuild'],
        'rulesetId': profile['rulesetId'], 'cacheDataBuild': source_build, 'packageBuilds': copy.deepcopy(profile['packageBuilds']),
        'contentReuse': copy.deepcopy(content_reuse),
        'eligibility': {'table': 'hero', 'field': 'isUsable', 'value': 1, 'order': 'native-table-row'},
        'scene': {'bossFixed': True, 'bossAttacks': False, 'defaultHit': True, 'stationarySingleTarget': True},
        'characters': characters, 'excluded': excluded,
        'summary': {'characterCount': len(characters), 'inputCount': sum(len(c['actions']) for c in characters),
            'charactersWithSourceIssues': sum(bool(c['issues']) for c in characters),
            'runtimeIntegratedCount': 0}, 'wholeRosterAccepted': False}
