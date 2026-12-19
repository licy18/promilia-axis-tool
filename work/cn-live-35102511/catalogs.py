"""Emit versioned catalogs from independently compiled or verified source rows."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

from prepare import BUILD, CONFIG, LANG, OLD, REPO, SNAPSHOT, module
from client.semantic import read_json

DATA = REPO/'src/data'
META={'sourceSnapshotId':SNAPSHOT,'build':BUILD,'dataBuild':BUILD}
MANIFEST='work/cn-live-35102511/source-manifest.json'


def compact(path, value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(value,ensure_ascii=False,separators=(',', ':'))+'\n',encoding='utf8',errors='backslashreplace')


def runner(root):
    table_dir=root/'native-tables'/CONFIG
    def doc(name): return read_json(table_dir/f'{name}.json')
    def table(name): return doc(name)['rows']
    def text(name):
        path=root/'native-tables'/LANG/f'lang_{name}.json'
        return {str(row['id']):row['value'] for row in read_json(path)['rows']}
    def one(name,key='id'):return {r[key]:r for r in table(name)}
    def emit(name,value):compact(DATA/f'cn{BUILD}{name}.json',value)
    roster=read_json(root/'heroes/roster.json')
    roster['evidence']=[MANIFEST]
    roster['fixturePath']=MANIFEST
    roster['sourceScope']='正式版 35102511 原生技能与固定 Boss 规划来源'
    roster.pop('contentReuse',None)

    pet_slots=[]
    for path in sorted((root/'pets').glob('pet-source-[0-9]*.json')):
        payload=read_json(path)
        pet=payload['pet']
        cap=int(dict(token.split('#') for token in payload['attributeSource']['difficultyTemplate']['baseAttribute'].split('|') if token)['6'])
        pet_slots.append({'id':pet['id'],'name':pet['name'],'initialLevel':1,'maxLevel':pet['maxLevel'],'maxSp':cap,
            'jointStrike':'601' in payload['slots']})
    commands={'sourceSnapshotId':SNAPSHOT,'actions':[],'jointStrikeActions':[],'pets':pet_slots}
    for hero in roster['characters']:
        hero_id=hero['characterId']
        path=root/'heroes'/f'cnCharacterSource_{hero_id}.json'
        payload=read_json(path)
        slots={int(token.split('#')[0]):int(token.split('#')[1]) for token in payload['bundle']['hero']['skillList'].split('|') if token}
        skills={r['skillId']:r for r in payload['bundle']['skills']}
        logic={r['skillId']:r for r in payload['sourceTables']['skillsub_logic']}
        controls={r['skillId']:r for r in payload['bundle']['controls']}
        for slot, key, kind, label, typ in [
            (5,'actions','pet-command','奇波指挥',8),
            (208,'jointStrikeActions','joint-attack','星结合击',10),
        ]:
            skill_id=slots.get(slot)
            if skill_id is None:
                continue
            level=skills[skill_id]['levels'][0]
            control_id=level['controlId']
            player=controls[control_id]['players'][0]
            frames=next((row['frameCount'] for row in player['frameCountDict'] if row['key']==0),None)
            if not isinstance(frames,int) or frames<=0:
                raise ValueError(f'Missing authored frame count for {hero_id}/{slot}')
            entry={'characterId':hero_id,'skillId':skill_id,'controlId':control_id,'name':label,
                'actionKind':kind,'standardName':label,'inputType':typ,
                'origin':{'kind':'hero-entry','field':'skillList','slot':slot,'scope':'input-candidate'},
                'sourceLevelRowId':level['sourceRow']['id'],'planningDurationFrames':frames,
                'sourceSkillTag':logic[control_id]['skillTag'],
                'evidence':f'hero[{hero_id}].skillList[{slot}];skillsub_logic[{control_id}];player.frameCountDict[0]'}
            commands[key].append(entry)
            if not any(a['skillId']==skill_id for a in hero['actions']):
                hero['actions'].append(entry)
    compact(DATA/f'generated/cn{BUILD}HeroPetCommandActions.json',commands)
    emit('PlanningCatalog',roster)
    cultivation=read_json(root/'player-data/cnCharacterCultivationCatalog.json')
    cultivation.pop('contentReuse',None)
    cultivation['scope']='正式版来源等级、定弦与星赐面板；第二被动统一未接线'
    emit('CultivationCatalog',cultivation)
    effects=read_json(root/'LoadoutEffects.json')
    emit('LoadoutEffects',effects)

    reference=read_json(DATA/'cn3217420LoadoutCatalog.json')
    catalogs={name:table(name) for name in reference['tables']}
    soul_ids={r['id'] for r in reference['tables']['soulessence']} | {10086,10148,10164}
    catalogs['soulessence']=[r for r in catalogs['soulessence'] if r['id'] in soul_ids]
    selected_heroes={h['characterId'] for h in roster['characters']}
    catalogs['hero']=[r for r in catalogs['hero'] if r['id'] in selected_heroes]
    entries={row['entryRowId'] for row in effects['gradeSkills'] if 'entryRowId' in row}
    entries.update(row['Id'] for row in reference['tables']['skill_entry'])
    catalogs['skill_entry']=[r for r in catalogs['skill_entry'] if r['Id'] in entries]
    effects_skills={r['skillId'] for r in effects['gradeSkills']}|{r['skillId'] for r in effects['sets']}
    effects_skills.update(entry['skillId'] for entry in catalogs['skill_entry'])
    catalogs['skill']=[r for r in catalogs['skill'] if r['id'] in effects_skills]
    for name in ('skill_level','skillsub_ele_value'):
        catalogs[name]=[row for row in catalogs[name] if row['skillId'] in effects_skills]
    for name in ('accessory','accessory_quality','accessory_set','soulessence','skill_entry','battle_info'):
        names=text(name)
        for item in catalogs[name]:
            item['displayName']=names.get(str(item.get('name',item.get('skillName'))),str(item.get('id',item.get('Id',item.get('attrVal')))))
            if name=='soulessence':item['displayDescription']=names.get(str(item['desc']),'')
            if name=='skill_entry':item['displayDescription']=names.get(str(item['skillCommonDesc']),'')
    emit('LoadoutCatalog',{**META,'kind':reference['kind'],'rulesetId':reference['rulesetId'],'tables':catalogs,
        'sources':{name:doc(name)['source'] for name in catalogs},'scope':'35102511 同版装配静态表'})

    names=text('enemy')
    stats=read_json(DATA/'cn3217420EnemyCatalog.json')
    ids=[*stats['panelIds'],*stats['breakIds']]
    properties=one('unit_property')
    values={r['id']:{int(k):float(v) if '.' in v else int(v) for k,v in (entry.split('#') for entry in r['baseAttribute'].split('|') if entry) if k and v}
        for r in table('template_value')}
    types=one('element_type')
    restraint={r['id']:{int(k):int(v) for k,v in (p.split('#') for p in r['restraint'].split('|') if p)} for r in types.values()}
    packs=defaultdict(list)
    pack_table=one('enemy_pack')
    for pack in pack_table.values():packs[pack['enemyId']].append(pack)
    enemies, base, growth, joint = [],{}, {},[]
    for row in table('enemy'):
        eid=row['id']
        target = {'largeThreshold':row['breakPoint'], 'points':[int(p) for p in row['kinsAtkPoint'].split('|') if p],
            'littleWeakMs':row['kinsHitTime']} if row['hpBarWeakness'] and 0<row['breakPoint']<10000 else None
        if target:joint.append({'enemyId':eid,'name':names.get(str(row['name']),str(eid)),**target})
        configs=[]
        for pack in [None,*packs[eid]]:
            pid=(pack and pack['propertyId']) or row['propertyId']
            template=(pack and pack['templateID']) or row['enemyType']
            pack_id=pack['id'] if pack else eid
            if pid not in properties:
                continue
            base_id=properties[pid]['baseAttributeId']
            if base_id not in values:
                continue
            configs.append({'packId':pack_id,'propertyId':pid,'baseTemplateId':base_id,'templateType':template})
            base[base_id]=[values[base_id].get(i,0) for i in ids]
            if template not in growth:
                first=(3000+template)*1000
                growth[template]={level:[values[first+level].get(i,1) for i in ids]
                    for level in range(1,201) if first+level in values}
        enemies.append({'id':eid,'name':names.get(str(row['name']),str(eid)),'hpWeights':[int(s) for s in row['hpIndex'].split('|') if s],
            'elementTypes':[int(x) for x in row['element'].split('|') if x],'isCanBreak':bool(row['hpBarWeakness']),
            'jointStrike':target,'configurations':configs})
    timer=next(int(r['value']) for r in table('game') if r['title']=='PET_BREAKSKILL_TIMER')
    emit('EnemyCatalog',{**META,'panelIds':stats['panelIds'],'breakIds':stats['breakIds'],
        'breakRatioKinds':stats['breakRatioKinds'],'pointWindowMs':timer,'enemies':enemies,
        'baseTemplates':base,'growthTemplates':growth,'restraint':restraint})
    emit('JointStrikeTargets',{**META,'kind':'cn-joint-strike-target-source','pointWindowMs':timer,'targets':joint,
        'sources':['enemy.breakPoint','enemy.kinsAtkPoint','enemy.kinsHitTime','game.PET_BREAKSKILL_TIMER']})

    abyss=module('live_abyss',OLD/'abyss-replay/extract-rules.py')
    from client.azur_objects import AzurObjects
    from client.mmap_tables import VStrings
    from client.native_fields import NativeFields
    import re
    intake=read_json(root/'intake.json')
    config=next(row for row in intake['decoded'] if row['assetPath'].endswith('/azurconfig.bytes'))
    graph=AzurObjects(Path(config['output']).read_bytes(),VStrings(Path(intake['vstring']['path']).read_bytes()[4120:]))
    layout=read_json(root/'layout.json')
    reader=NativeFields(graph,layout['types'],layout['readers'],layout['enums'])
    values_for_environment={}
    for node in graph.by_key.values():
        if node['localId']!=0: continue
        path=graph.strings.get(node['assetPathId']) or ''
        match=re.search(r'/ast_(17001[0-9]+)[.]asset$',path)
        if match:
            values_for_environment[int(match[1])]=(node,reader.object(node['pointer'],node['type'])['fields'])
    dungeon=one('dungeon')
    enemy_map=one('enemy')
    groups=one('world_enemy_group')
    buffs=one('abbys_buff')
    floor_name=text('abbys_level')
    buff_name=text('abbys_buff')
    season_by_floor={}
    for season in table('abbys_time'):
        start_raw,end_raw=str(season['startTime']),str(season['endTime'])
        window=f"{start_raw[4:6]}/{start_raw[6:8]}–{end_raw[4:6]}/{end_raw[6:8]}" if len(start_raw)>=8 and len(end_raw)>=8 else ''
        for lid in map(int,filter(None,str(season['level']).split('|'))):
            season_by_floor[lid]={'seasonId':season['id'],'seasonLabel':f"第 {season['id']} 期",'seasonWindow':window}
    floors=[]
    for row in table('abbys_level'):
        if row['mode'] not in (1,2) and row['id'] not in season_by_floor:
            continue
        environment=None
        if row['buffId']:
            buff=buffs[row['buffId']]
            environment=abyss.build_environment(buff,buff_name[str(buff['name'])],values_for_environment)
        rooms=[]
        for room_id in map(int,row['dungeonId'].split('|')):
            r=dungeon[room_id]
            level, scene=r['diffType'], r['groupId']+6121
            world={item['id']:item['expandId'] for item in table(f'worldmap_{scene}') if item.get('spawnerId')==99016}
            waves=[]
            for token in r['difficultIndex'].split('|'):
                if not token: continue
                oid,*parts=map(int,token.split('#'))
                group=world[oid]
                multiplier={str(k):v for k,v in zip(parts[::2],parts[1::2])}
                counts=Counter(map(int,groups[group]['enemyList'].split('|')))
                members=[]
                for pack_id, count in counts.items():
                    pack=pack_table[pack_id]
                    enemy=enemy_map[pack['enemyId']]
                    base_id=properties[pack['propertyId'] or enemy['propertyId']]['baseAttributeId']
                    growth_id=(3000+(pack['templateID'] or enemy['enemyType']))*1000+level
                    members.append({'enemyId':enemy['id'],'packId':pack_id,'count':count,
                        'attackTemplate':[values[base_id][1],values[growth_id][1]]})
                waves.append({'spawnObjectId':oid,'spawnGroupId':group,'attributeMultipliers':multiplier,'enemies':members})
            rooms.append({'id':room_id,'level':level,'sceneId':scene,'waves':waves})
        floors.append({'floorId':row['id'],'name':floor_name[str(row['name'])],'environment':environment,'rooms':rooms,
            **(season_by_floor[row['id']] if row['id'] in season_by_floor else {}),
            **({'environmentPolicy':'selectable-not-assumed','buffGroupIds':list(dict.fromkeys(map(int,row['buffGroupid'].split('|'))))}
               if row['mode']==3 else {})})
    emit('AbyssRooms',{**META,'floors':floors})

    global_config=next(row for row in read_json(root/'default-objects.json')['objects']
        if row['assetPath'].endswith('/ast_globalbattleconfig.asset'))
    offset=global_config['data']['petEnterOffset']
    emit('PetPlacementReference',{**META,'sourceField':'ConfigGlobalBattleConfig.petEnterOffset',
        'enterOffsetQ16':{key:int(v['_serializedValue']) for key,v in offset.items()},'evidence':MANIFEST})
    print({'heroes':len(roster['characters']),'pets':len(pet_slots),'souls':len(soul_ids),
        'enemies':len(enemies),'floors':len(floors),'rooms':sum(len(row['rooms']) for row in floors)})


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('scratch',type=Path)
    a=p.parse_args()
    runner(a.scratch.resolve())
