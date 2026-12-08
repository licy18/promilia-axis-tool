"""整理当前可玩角色培养表，供同一培养编译器使用。"""
import argparse,json
from pathlib import Path

def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))

def weak_point_element_reference(source):
    """已验证当前全局配置及MMap子图；不从编辑名推断破绽语义。"""
    f=source['element']['fields'];identity=source['elementSource']
    if not source['globalConfigSource']['currentSliceCrcVerified'] or f['specialElementType']['rawValue']!=3 or f['time']!=-1:
        raise ValueError('破绽引用需要当前全局切片及实际Vitals永久元素')
    if f['elementConfigId']!=source['globalConfigSource']['value'] or f['intParam4']<=0:
        raise ValueError('破绽ID或实际消耗标签未绑定')
    objects=[{'key':row['source']['assetPath']+'|'+row['source']['localId'],
              'source':row['source'],'data':row['data']} for row in source['objects']]
    return {'policy':source.get('runtimePolicy','source-local-weak-performance-next-update-reference'),
            'sourceSnapshotId':source['sourceSnapshotId'],
            'elementId':f['elementConfigId'],'name':f['elementNameVS']['value'],
            'assetPath':identity['assetPath'],'localId':identity['localId'],'packageBuild':source['packageBuild'],
            'consumeSkillTagMask':f['intParam4'],'childElementIds':f['baseIntParams'][9:],
            'beforeConsumeEventType':22,'afterConsumeEventType':23,'objects':objects}

def weak_break_reference(catalog,weak_point_element=None):
    """从同一培养数据派生假想Boss的共有时钟，不冒充具体Boss模板。"""
    tables=catalog['tables']
    template_ids=sorted({row['baseAttributeId'] for row in tables['unit_property']})
    templates={row['id']:dict(part.split('#') for part in row['baseAttribute'].split('|'))
               for row in tables['template_value'] if row['id'] in template_ids}
    definitions={row['attrVal']:row for row in tables['battle_info']}
    properties=[]
    for attribute_id in range(217,222):
        values={float(templates[template_id][str(attribute_id)]) for template_id in template_ids}
        if len(values)!=1:
            raise ValueError(f'基础模板属性{attribute_id}不再共有，需重新指定参考Boss时钟')
        value=values.pop()
        properties.append({'id':attribute_id,'rawValue':int(value) if value.is_integer() else value,
                           'isCalRatio':definitions[attribute_id]['isCalRatio']})
    result={'kind':'cn-native-common-template-weak-break-reference',
            'rulesetId':catalog['rulesetId'],'build':catalog['build'],'dataBuild':catalog['dataBuild'],
            'sourceSnapshotId':catalog['sourceSnapshotId'],'templateIds':template_ids,'properties':properties,
            'scenePolicy':'stationary-reference-boss-common-template-clock',
            'scope':f'当前客户端{len(template_ids)}基础模板共有参数；参考Boss保留独立韧性基线，不声明某具体Boss模板或宿主次序实测'}
    if weak_point_element is not None:
        if weak_point_element['sourceSnapshotId']!=catalog['sourceSnapshotId']:
            raise ValueError('破绽配置与当前培养来源不一致')
        result['weakPointElement']=weak_point_element
    return result

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--weak-point-source',type=Path)
    parser.add_argument('--roster',type=Path,default=Path('src/data/cnPlayablePlanningRoster.json'))
    parser.add_argument('--tables',type=Path,default=Path('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable'))
    parser.add_argument('--out-dir',type=Path)
    args=parser.parse_args()
    roster=read(args.roster)
    ids={hero['characterId'] for hero in roster['characters']}
    baseline=read('src/data/cnXiaoyuCultivation.json')
    root=args.tables
    documents={name:read(root/(name+'.json')) for name in baseline['tables']}
    if any(document.get('source',{}).get('directory')!='native-table-data' or
           str(document['source'].get('build'))!=roster['cacheDataBuild'] for document in documents.values()):
        raise ValueError('培养表缺少同一版本的原生来源')
    tables={name:document['rows'] for name,document in documents.items()}
    for name in ['hero','talent_rank','hero_grade','hero_grade_effect']:
        key='id' if name=='hero' else 'heroId'
        tables[name]=[row for row in tables[name] if row[key] in ids]
    properties={hero['propertyId'] for hero in tables['hero']}
    tables['unit_property']=[row for row in tables['unit_property'] if row['id'] in properties]
    values={row['baseAttribute'] for row in tables['template_hero']}|{row['baseAttributeId'] for row in tables['unit_property']}
    tables['template_value']=[row for row in tables['template_value'] if row['id'] in values]
    runes={int(token) for row in tables['talent_rank'] for token in row['rankBreakthroughItem'].split('|') if token}
    tables['talent_rune']=[row for row in tables['talent_rune'] if row['id'] in runes]
    # Keep the existing compiler's source projection, without localized caches
    # or unrelated native-table fields growing the first configuration load.
    tables={name:[{key:row[key] for key in baseline['tables'][name][0]} for row in rows] for name,rows in tables.items()}
    catalog={'kind':'cn-planning-cultivation-catalog','rulesetId':roster['rulesetId'],'build':roster['mechanicsBuild'],
        'dataBuild':roster['dataBuild'],'sourceSnapshotId':roster['sourceSnapshotId'],'tables':tables,
        'sources':{name:{**document['source'],'file':str(root/(name+'.json'))} for name,document in documents.items()},
        'contentReuse':roster['contentReuse'],'scope':'当前来源等级与星赋面板；第二被动统一未接线，非小玉定弦效果另需运行接线'}
    destination=args.out_dir or Path('src/data')
    destination.mkdir(parents=True,exist_ok=True)
    old_reference=destination/'cnWeakBreakReference.json'
    previous=read(old_reference) if old_reference.exists() else {}
    point=weak_point_element_reference(read(args.weak_point_source)) if args.weak_point_source else (
        previous.get('weakPointElement') if previous.get('sourceSnapshotId')==catalog['sourceSnapshotId'] else None)
    weak_break=weak_break_reference(catalog,point)
    output=destination/'cnCharacterCultivationCatalog.json'
    output.write_text(json.dumps(catalog,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    old_reference.write_text(json.dumps(weak_break,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    records=[{'characterId':hero['id'],'talentRanks':len([r for r in tables['talent_rank'] if r['heroId']==hero['id']]),
        'grades':len([r for r in tables['hero_grade'] if r['heroId']==hero['id']])} for hero in tables['hero']]
    report=(args.out_dir or Path('work/cn-all-characters'))/'cultivation-data-build.json'
    report.write_text(json.dumps({'sourceSnapshotId':roster['sourceSnapshotId'],
        'characters':records,'tables':{name:len(rows) for name,rows in tables.items()},'bytes':output.stat().st_size},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print({'characters':len(records),'bytes':output.stat().st_size})

if __name__=='__main__':
    main()
