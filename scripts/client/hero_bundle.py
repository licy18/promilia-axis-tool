"""Current CN hero intake closure. Source reachability is not runtime readiness."""
import copy


def collect_native_program_element_keys(initial_keys, objects):
    """Resolve SpecialState GetElement(int) through the native default path."""
    initial=set(initial_keys);needed=set(initial);pending=sorted(initial,reverse=True);seen=set();references=[]
    def uid_keys(value):
        if isinstance(value,dict):
            if 'assetPath' in value and 'localId' in value and not value.get('null'):
                yield value['assetPath']+'|'+str(value['localId'])
            else:
                for child in value.values():yield from uid_keys(child)
        elif isinstance(value,list):
            for child in value:yield from uid_keys(child)
    while pending:
        key=pending.pop()
        if key in seen:continue
        seen.add(key);node=objects.get(key)
        if node is None:continue
        fields=node.get('data',{}).get('fields',{})
        if node.get('source',{}).get('type')=='ConfigSpecialStateBehaviorData' and fields.get('specialStateType',{}).get('rawValue')==2:
            element_id=fields.get('intParam')
            if type(element_id) is not int or element_id<=0:raise ValueError('SpecialState GetElement needs a positive source ID')
            target=f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{element_id}.asset|0'
            resolved=objects.get(target)
            if resolved is not None and resolved.get('data',{}).get('fields',{}).get('elementConfigId')!=element_id:
                raise ValueError('SpecialState element identity conflicts with its native default path')
            references.append({'sourceKey':key,'elementId':element_id,'targetKey':target,'resolved':resolved is not None})
            if target not in needed:needed.add(target);pending.append(target)
        if key not in initial:
            for child in uid_keys(node.get('data')):
                if child not in needed:needed.add(child);pending.append(child)
    return needed,references


def bind_hero_unit(hero,units,colliders,runtime_colliders=None):
    matches=[r for r in units if r['id']==hero['unitId']]
    if len(matches)!=1:raise ValueError('hero unit missing or ambiguous')
    unit=matches[0]
    shapes=[r for r in colliders if r['id']==unit['colliderId']]
    if len(shapes)!=1:raise ValueError('unit collider missing or ambiguous')
    result={'unit':copy.deepcopy(unit),'collider':copy.deepcopy(shapes[0]),
        'colliderRuntimeReady':False,'pending':['collider-list-native-shape-layout','movement-and-collision-response']}
    if runtime_colliders is not None:
        runtime=[row for row in runtime_colliders if row['id']==unit['id']]
        if len(runtime)!=1:raise ValueError('unit runtime collider missing or ambiguous')
        result['runtimeCollider']=copy.deepcopy(runtime[0])
    return result


def supplement_vectors(node, reader, only_field_types=None):
    """Fill only newly proven fields, retaining all prior decoded values."""
    count=0
    if isinstance(node,dict):
        kind=node.get('sourceType');pointer=node.get('sourcePointer')
        if kind and pointer and isinstance(node.get('fields'),dict):
            for name,field in reader.schema.get(kind,{}).items():
                if only_field_types is not None and field.get('type') not in only_field_types:continue
                known_integer_vectors=field.get('type')=='ConfigArray<Vector3Int>' and reader.readers.get('Vector3IntSize')==12 and 'offset' in field
                known_fixed_vectors=field.get('type')=='ConfigArray<MyVector3>' and reader.readers.get('MyVector3Size')==24 and 'offset' in field
                known_enum_array=field.get('type') in [f'ConfigArray<{kind}>' for kind in getattr(reader,'readers',{}).get('Int32EnumArrayTypes',())] and 'offset' in field
                known_wide_enum=field.get('type') in getattr(reader,'readers',{}).get('Int64EnumTypes',()) and 'offset' in field and reader.matches(field.get('readerRva'),'long')
                if not known_integer_vectors and not known_fixed_vectors and not known_enum_array and not known_wide_enum and field.get('sourcePattern') not in ('hidden-return-vector3-ret-bounded','hidden-return-myvector3-ret-bounded','hidden-return-uobject-id-ret-bounded','typed-ebx-primitive-tail'):continue
                value=reader.field(pointer+field['offset'],field,())
                if name in node['fields'] and node['fields'][name]!=value:raise ValueError('vector supplement changes existing value')
                if name not in node['fields']:count+=1
                node['fields'][name]=value
                node['issues']=[i for i in node.get('issues',[]) if i.get('field')!=name]
        for value in node.values():count+=supplement_vectors(value,reader,only_field_types)
    elif isinstance(node,list):
        for value in node:count+=supplement_vectors(value,reader,only_field_types)
    return count


def bind_occurrence_forms(native, occurrences):
    """Keep player/track membership; never concatenate the alternative forms."""
    key=lambda r:(r['assetPath'],str(r['localId']))
    players=native['data']['skillPlayers'];result=[]
    for occurrence in occurrences:
        track=native['tracks'][occurrence['trackOccurrence']]
        if track['data']['sourcePointer']!=occurrence['trackPointer']:raise ValueError('track occurrence source mismatch')
        line=track['data']['behaviorlineControl'][occurrence['lineOrdinal']]
        ref=line['behaviorList'][occurrence['behaviorOrdinal']]
        if '|'.join(key(ref))!=occurrence['sourceKey']:raise ValueError('behavior occurrence source mismatch')
        forms=[i for i,p in enumerate(players) if key(track['reference']) in {key(r) for r in p['skillTrackDatas']}]
        if not forms:raise ValueError('track has no native player membership')
        result.append({**occurrence,'formIndices':forms,'trackGroupIndex':line['trackGroupIndex'],
            'trackLabel':line['trackNameVS'],'trackMuted':track['data']['mute'],
            'runtimeReady':False})
    return result


def bind_damage_levels(control, skill_id, level, overrides):
    """Apply exact skill/level overrides to each compound damage source."""
    ids={}
    for leaf in control['damageLeaves']:ids.setdefault(leaf['elementId'],set()).add(leaf['sourceKey'])
    selected=[r for r in overrides if r['skillId']==skill_id and r['level']==level]
    result=[]
    for leaf in control['damageLeaves']:
        rows=[r for r in selected if r['elementId']==leaf['elementId']]
        if len(rows)>1 or (rows and len(ids[leaf['elementId']])!=1):raise ValueError('ambiguous damage override source')
        params=list(leaf['formulaParameters'])
        for row in rows:
            seen=set()
            for token in row['valueParam'].split('|'):
                if not token:continue
                index,value=map(int,token.split('#'))
                if index in seen or not 1<=index<=len(params):raise ValueError('invalid damage parameter override')
                seen.add(index);params[index-1]=value
        result.append({'sourceKey':leaf['sourceKey'],'elementId':leaf['elementId'],
            'skillId':skill_id,'level':level,'formulaIds':leaf['formulaIds'],
            'formulaParameters':params,'overrideRows':copy.deepcopy(rows),'runtimeReady':False,
            **({'projectileOrigins':copy.deepcopy(leaf['projectileOrigins'])} if leaf.get('projectileOrigins') else {})})
    return result


def attach_projectile_damage(controls, graph, owner_key, *, build='2160028'):
    if graph.get('build')!=build or graph.get('ownerKey')!=owner_key:raise ValueError('projectile graph owner/build mismatch')
    bullets={b['bulletId']:b for b in graph['bullets']}
    elements={o['source']['assetPath']+'|'+o['source']['localId']:o for o in graph['elementSources']}
    for control in controls:
        root_keys={r['sourceKey'] for r in control['rootOccurrences']}
        queue=[int(bid) for bid,origins in graph['seeds'].items() if root_keys.intersection(origins)]
        seen=set();leaves={d['sourceKey']:d for d in control['damageLeaves']};links=[]
        while queue:
            bid=queue.pop(0)
            if bid in seen:continue
            seen.add(bid);bullet=bullets.get(bid)
            if not bullet:continue
            links.append({'bulletId':bid,'source':bullet['source'],'branches':copy.deepcopy(bullet['branches'])})
            queue.extend(bullet['referencedBulletIds'])
            for branch in bullet['branches']:
                for action in branch['actions']:
                    for reference in action['elements']:
                        if reference['status']!='unique':continue
                        source=reference['sources'][0];key=source['assetPath']+'|'+source['localId'];obj=elements.get(key)
                        if not obj or source['type']!='ConfigTDamageElementParams':continue
                        f=obj['data']['fields'];fp=f['formulaParams']['fields']
                        leaf=leaves.setdefault(key,{'sourceKey':key,'elementId':f['elementConfigId'],
                            'formulaIds':sorted({i for i in [fp['function_1'],fp['function_2'],f.get('function_3',0)] if i}),
                            'formulaParameters':fp['formulaParamValues'],'runtimeReady':False})
                        leaf.setdefault('projectileOrigins',[]).append({'bulletId':bid,'branchIndex':branch['index'],
                            'actionOrdinal':action['ordinal'],'conditions':copy.deepcopy(branch['conditions']),
                            'conditionMode':branch['conditionMode'],'delay':action['delay'],'maxCount':action['maxCount']})
        control['projectileSources']=links
        control['damageLeaves']=list(leaves.values())
    return list(elements.values())


def bind_effective_damage_levels(skills, tables, controls, overrides, owned_level_candidates=None):
    """Owner.GetSkillLevel: direct owned skill, then direct parent, then 1.

    These are candidate bindings; presence in the owner's runtime skill map is
    still required to choose one. Parent levels do not rename the child skill's
    element override namespace or fabricate child skill_level rows.
    """
    definitions={r['id']:r for r in tables['skill']}
    if len(definitions)!=len(tables['skill']):raise ValueError('ambiguous skill definition')
    for skill in skills:
        definition=definitions.get(skill['skillId'])
        if not definition:continue
        parent=definition.get('parentSkill',0)
        if parent==skill['skillId']:raise ValueError('self-parent skill')
        skill['levelResolution']={'directSkillId':skill['skillId'],'parentSkillId':parent,'fallbackLevel':1,
            'requiresOwnedSkillState':True,'sourceRow':copy.deepcopy(definition)}
        control_ids={l['controlId'] for l in skill['levels']}
        if len(control_ids)!=1:continue
        control=controls.get(next(iter(control_ids)))
        if not control:continue
        levels={1}|{l['sourceRow']['level'] for l in skill['levels']}
        if parent:levels.update(r['level'] for r in tables['skill_level'] if r['skillId']==parent)
        levels.update((owned_level_candidates or {}).get(skill['skillId'], []))
        skill['effectiveDamageLevels']=[{'effectiveLevel':lv,'controlId':control['skillId'],
            'bindings':bind_damage_levels(control,skill['skillId'],lv,overrides),'runtimeReady':False} for lv in sorted(levels)]


def collect_skill_origins(owner, tables, hero_id):
    origins={}
    def add(skill_id, origin):
        origins.setdefault(int(skill_id),[]).append(origin)
    for entry in owner['entries']:
        add(entry['skillId'],{'kind':'hero-entry','scope':entry['scope'],'field':entry['field'],'source':entry['source']})
    for row in tables['hero_rank']:
        if row['heroId']!=hero_id:continue
        for token in row['skill'].split('|'):
            if token:add(token,{'kind':'rank-skill','row':copy.deepcopy(row),'activationReady':False})
    effects={r['id']:r for r in tables['hero_grade_effect']}
    for row in tables['hero_grade']:
        if row['heroId']!=hero_id:continue
        for token in row['mainSkill'].split('|'):
            if not token:continue
            effect=effects.get(int(token))
            if not effect or effect['heroId']!=hero_id:raise ValueError('missing-or-mismatched-grade-effect')
            for field in ('gradeSkill','switchSkill'):
                for skill in effect[field].split('|'):
                    if not skill:continue
                    origin={'kind':'grade-effect-skill','field':field,'gradeRow':copy.deepcopy(row),
                        'effectRow':copy.deepcopy(effect),'activationReady':False}
                    if field=='switchSkill':
                        pair=skill.split('#')
                        if len(pair)!=2 or not all(value.isdecimal() and int(value)>0 for value in pair):
                            raise ValueError('invalid grade replacement mapping')
                        source_skill,target_skill=map(int,pair)
                        origin.update(kind='grade-replacement-skill',sourceSkillId=source_skill,targetSkillId=target_skill)
                        add(target_skill,origin)
                    else:add(skill,origin)
    for row in tables.get('hero_break', []):
        if row['id']!=hero_id:continue
        for token in row['breakSkillList'].split('|'):
            if not token:continue
            stage,skill=map(int,token.split('#'))
            add(skill,{'kind':'break-skill','stage':stage,'row':copy.deepcopy(row),'activationReady':False})
    return origins


def compile_native_skill_rows(build, origins, tables, texts, controls):
    lookup_evidence = {'methodRva':'0x1CA6BD0'} if build == '2160028' else {
        'method':'SkillUtility.LoadSkillConfigWithFallback (3217420)'}
    text_index={}
    for row in texts['rows']:
        key=(row['rowId'],row['skillId'],row['level'])
        if key in text_index:raise ValueError('duplicate skill text identity')
        text_index[key]=row
    control_index={c['skillId']:c for c in controls}
    if len(control_index)!=len(controls):raise ValueError('ambiguous control ID')
    skills=[];selected=set();issues=[]
    for skill_id,evidence in sorted(origins.items()):
        levels=[]
        for row in tables['skill_level']:
            if row['skillId']!=skill_id:continue
            # Native LoadSkill 1ca6df3..1ca6e96 resolves mapped/grade/original
            # skill IDs BEFORE reading TDSkillLevel. Its subSkillId column is
            # not a control alias. Current LoadPassiveSkill takes this exact
            # same lookup path, including skillType=2 logic passives.
            control_id=skill_id
            control=control_index.get(control_id);text=text_index.get((row['id'],skill_id,row['level']))
            if control:selected.add(control_id)
            if not control:issues.append({'kind':'missing-control','skillId':skill_id,'level':row['level'],'controlId':control_id})
            if not text:issues.append({'kind':'missing-text','skillId':skill_id,'level':row['level'],'rowId':row['id']})
            levels.append({'sourceRow':copy.deepcopy(row),'text':copy.deepcopy(text),
                'controlId':control_id,'controlLookup':{'policy':'native-skill-id-definition',
                    **lookup_evidence,'legacySubSkillId':row['subSkillId'],
                    'lookupSkillId':skill_id},'runtimeReady':False})
        if not levels:issues.append({'kind':'missing-skill-level','skillId':skill_id})
        skills.append({'skillId':skill_id,'origins':evidence,'levels':levels,
            'programKind':'native-control'})
    chosen=[copy.deepcopy(control_index[i]) for i in sorted(selected)]
    return skills, chosen, issues


def compile_hero_bundle(owner, cultivation, texts, controls):
    build = str(owner.get('build'))
    if build not in ('2160028', '3217420', '35102511') or any(str(x.get('build'))!=build for x in (cultivation,texts)):
        raise ValueError('current CN source build required')
    if owner['kind']!='cn-native-owner-source-contract' or not owner['ownerKey'].startswith('hero:'):
        raise ValueError('native hero source contract required')
    hero_id=int(owner['ownerKey'].split(':')[1]);tables=cultivation['tables']
    heroes=[r for r in tables['hero'] if r['id']==hero_id]
    if len(heroes)!=1:raise ValueError('unique current hero required')
    skills, chosen, issues = compile_native_skill_rows(build, collect_skill_origins(owner,tables,hero_id), tables, texts, controls)
    return {'kind':'cn-hero-intake-bundle','build':build,'rulesetId':owner['rulesetId'],
        'ownerKey':owner['ownerKey'],'name':owner['name'],'hero':heroes[0],
        'cultivation':{t:[r for r in tables[t] if r.get('heroId',r.get('id'))==hero_id]
            for t in ('hero_rank','hero_grade','hero_grade_effect','hero_break') if t in tables},
        'skills':skills,'controls':chosen,'issues':issues,'runtimeReady':False,
        'pending':['cultivation-activation-and-live-attributes','input-and-track-branch-selection',
            'native-cost-and-cooldown-execution','collision-and-projectile-hit-clock','effects-and-resource-state',
            'production-timeline-and-workbench-acceptance'],
        'summary':{'entrySkillCount':len(owner['entries']),'expandedSkillCount':len(skills),
            'skillLevelCount':sum(len(s['levels']) for s in skills),'controlCount':len(chosen),
            'rootOccurrenceCount':sum(len(c['rootOccurrences']) for c in chosen),
            'reachableDamageSourceCount':len({d['sourceKey'] for c in chosen for d in c['damageLeaves']}),
            'executableActionCount':0}}
