"""Recover current hero projectile logic and its numeric element references."""
import argparse,gzip,json,re
from pathlib import Path
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields
from client.hero_bundle import supplement_vectors


def bullet_ids(value):
    if isinstance(value,dict):
        for k,v in value.items():
            if k in ('bulletId','linkBulletId') and isinstance(v,int) and v>0:yield v
            else:yield from bullet_ids(v)
    elif isinstance(value,list):
        for v in value:yield from bullet_ids(v)


def resolve_native_element_id(element_id, sources, *, build='2160028'):
    """GetElement(int) loads the formatted root path, not any matching ID."""
    resource_path=f'Config/Battle/Element/Assets/ast_{element_id}.asset'
    asset_path='Assets/ResourcesAssets/'+resource_path
    selected=[source for source in sources if source['assetPath']==asset_path and str(source['localId'])=='0']
    return {'elementId':element_id,'status':'unique' if len(selected)==1 else 'missing-or-ambiguous','sources':selected,
        'candidateSources':sources,'lookup':{'policy':'native-element-id-default-path','resourcePath':resource_path,
            **({'methodRva':'0x1BE4130','formatLiteralRva':'0x1020AD88'} if build == '2160028' else
               {'method':f'SkillConfigManager.GetElement ({build})'})}}


def create_native_reader(root,schema_path,decoded_root=None):
    read=lambda p:json.loads(p.read_text(encoding='utf8'))
    d=Path(decoded_root) if decoded_root is not None else root/'decoded-2160028-v2'
    graph=AzurObjects(next(d.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(d.glob('*vstring_vstring*')).read_bytes()))
    schema=read(schema_path)['types']
    curve=schema['ConfigAnimationCurve']
    if curve['Length']['getterRva']!=0x33f0e40 or curve['keys']['offset']!=0 or curve['keys']['type']!='ConfigArray<ConfigKeyframe>':
        raise ValueError('unbound current AnimationCurve getter layout')
    curve['Length']={**curve['Length'],'derived':{'operation':'last-curve-key-time','arrayField':'keys'}}
    enums=re.findall(r'(?:public|private|internal) enum ([\w.]+)',(root/'code/dump/dump.cs').read_text(encoding='utf8'))
    # Current 2451868 ConfigTAccumulatedConsumeElementParams.clearTypes uses
    # ReadArray(..., 56); the nested enum has the default Int32 storage.
    enums.append('TAccumulatedConsumeElementParams.EConsumeEClearType')
    reader=NativeFields(graph,schema,{'int':[0x33f0190,0x6a6c680],'uint':[0x33f06b0,0x6a6d760],'bool':[0x33efc60,0x6a6ac30],
        'float':[0x33f0510,0x6a6d440],'long':[0x33f0260,0x6a6c9a0],'VString':[0x33f09b0,0x6a6c680],
        'array':0x6a6a690,'pointer':[0x33f0370,0x6a6c680],'UObjectId':0x33f0880,'MyFloat':0x6a6cef0,'MyVector3':0x6a6d0a0,'Vector3':0x6a6e7b0,
        'Vector3IntSize':12,'MyVector3Size':24,'MyCurveKeyframeSize':32,'ConfigKeyframeSize':32,
        'Int32EnumArrayTypes':['ESkillSlotType','TAccumulatedConsumeElementParams.EConsumeEClearType'],
        'Int64EnumTypes':['EEntityTypeFilter']},enums)
    return reader


def create_context(root,schema_path,decoded_root=None,*,current_effects_only=False):
    reader=create_native_reader(root,schema_path,decoded_root)
    graph=reader.graph
    paths={}
    for obj in graph.by_key.values():
        if obj['type']=='ConfigBulletConfig':paths.setdefault(graph.strings.get(obj['assetPathId']),[]).append(obj)
    elements={};by_key={}
    if current_effects_only:
        if decoded_root is None:raise ValueError('current projectile elements need the explicit decoded client')
        effect_objects={}
        for obj in graph.by_key.values():
            asset=graph.strings.get(obj['assetPathId'])
            if asset and '/Battle/Element/' in asset:
                effect_objects[asset+'|'+str(obj['localId'])]=obj
        def read_effect(key):
            if key not in by_key and key in effect_objects:
                obj=effect_objects[key];by_key[key]={'source':graph.identity(obj),'data':reader.object(obj['pointer'],obj['type'])}
            return by_key.get(key)
        return {'graph':graph,'reader':reader,'paths':paths,'elements':elements,'by_key':by_key,'readEffect':read_effect}
    with gzip.open(root/'native-effects-2160028-v6/effects.jsonl.gz','rt',encoding='utf8') as stream:
        for line in stream:
            obj=json.loads(line);eid=obj['data']['fields'].get('elementConfigId')
            by_key[obj['source']['assetPath']+'|'+obj['source']['localId']]=obj
            if eid:elements.setdefault(eid,[]).append(obj)
    return {'graph':graph,'reader':reader,'paths':paths,'elements':elements,'by_key':by_key}


def collect(root,hero_dir,schema_path,context=None,output=None):
    read=lambda p:json.loads(p.read_text(encoding='utf8'))
    intake=read(hero_dir/'intake.json')
    if intake['build']!='2160028':raise ValueError('current hero intake required')
    context=context or create_context(root,schema_path)
    seeds={}
    with gzip.open(hero_dir/'objects.jsonl.gz','rt',encoding='utf8') as stream:
        for line in stream:
            obj=json.loads(line)
            if obj['source']['type']=='ConfigCreateBulletBehaviorData':
                for bid in bullet_ids(obj['data']):seeds.setdefault(bid,[]).append(obj['key'])
    result=compile_native_bullet_graph(intake['ownerKey'],seeds,context)
    destination=output or hero_dir/'bullet-graph.json'
    destination.parent.mkdir(parents=True,exist_ok=True)
    destination.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    return {'bulletSeeds':len(seeds),'bullets':len(result['bullets']),'elements':len(result['elementSources']),'issues':len(result['issues'])}


def compile_native_bullet_graph(owner_key,seeds,context,*,build='2160028',skip_missing_target_elements=False):
    graph,reader,paths,elements,by_key=(context[k] for k in ('graph','reader','paths','elements','by_key'))
    read_current=context.get('readEffect')
    queue=list(sorted(seeds));seen=set();bullets=[];issues=[];resolved={};missing_targets=[]
    while queue:
        bid=queue.pop(0)
        if bid in seen:continue
        seen.add(bid);asset=f'Assets/ResourcesAssets/Config/Battle/BulletList/ast_bullet_{bid}.asset'
        matches=paths.get(asset,[])
        if len(matches)!=1:issues.append({'bulletId':bid,'reason':'missing-or-ambiguous-bullet-source'});continue
        obj=matches[0];data=reader.object(obj['pointer'],obj['type']);fields=data['fields']
        if fields.get('bulletId')!=bid:raise ValueError('bullet numeric identity mismatch')
        branches=[]
        for index,logic in enumerate(fields.get('bulletLogicObjects',[])):
            f=logic['fields'];actions=[]
            for ordinal,action in enumerate(f['actionObjects']):
                a=action['fields'];refs=[]
                if a['actionType']['rawValue'] in (0,1):
                    for element_index, entry in enumerate(a['actionElementParameter']['fields']['elementInfos']):
                        eid=entry['fields']['elementId'];candidates=elements.get(eid,[])
                        if read_current:
                            native=read_current(f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{eid}.asset|0')
                            if native is None and skip_missing_target_elements and a['actionType']['rawValue']==0:
                                # ExecuteElementToTarget exits on a null lookup before injecting or counting it.
                                missing_targets.append({'bulletId':bid,'branchIndex':index,'actionOrdinal':ordinal,
                                    'elementIndex':element_index,'elementId':eid,'reason':'source-null-target-element'})
                                continue
                            candidates=[native] if native and native['data']['fields'].get('elementConfigId')==eid else []
                            if not candidates:issues.append({'bulletId':bid,'elementId':eid,'reason':'current-projectile-element-source-missing'})
                        refs.append(resolve_native_element_id(eid,[candidate['source'] for candidate in candidates],build=build))
                        for c in candidates:resolved[c['source']['assetPath']+'|'+c['source']['localId']]=c
                actions.append({'ordinal':ordinal,'actionType':a['actionType']['rawValue'],'delay':a['doDelayActionTime'],
                    'maxCount':a['doActionMaxCount'],'elements':refs,
                    **({'remove':a['actionRemoveBulletParameter']['fields']} if a['actionType']['rawValue']==2 else {}),
                    **({'summon':a['actionSummonBulletParameter']['fields']} if a['actionType']['rawValue']==3 else {}),
                    **({'movement':a['actionChangeMoveParameter']['fields']} if a['actionType']['rawValue']==4 else {}),
                    **({'targetAcquisition':a['actionGetBulletParameter']['fields']} if a['actionType']['rawValue']==6 else {}),
                    **({'presentation':a['actionPlayEffect']['fields']} if a['actionType']['rawValue']==7 else {}),
                    **({'reflection':a['actionReflexBulletParameter']['fields']} if a['actionType']['rawValue']==8 and 'actionReflexBulletParameter' in a else {}),
                    **({'colliderModification':a['actionModifyCollider']['fields']} if a['actionType']['rawValue']==9 else {}),
                    **({'preColliderModification':a['actionModifyPreCollider']['fields']} if a['actionType']['rawValue']==10 and 'actionModifyPreCollider' in a else {}),
                    **({'customVariableChanges':a.get('actionModifyCustomVariable', {}).get('fields', {}).get('customVariables', [])}
                       if a['actionType']['rawValue']==12 else {}),
                    **({'rotationReset':a['actionResetRotationParameter']['fields']} if a['actionType']['rawValue']==16 and 'actionResetRotationParameter' in a else {})})
            branches.append({'index':index,'conditionMode':f['operatorType']['rawValue'],
                'conditions':[c['fields'] for c in f['conditionObjects']],'actions':actions})
        dependencies=sorted(set(bullet_ids(data))-{bid})
        bullets.append({'bulletId':bid,'source':graph.identity(obj),'data':data,'branches':branches,
            'collision':{**{k:fields[k] for k in ('repeatTime','repeatCount') if k in fields},
                'geometry':{k:fields[k] for k in ('collision','collisionType','bulletCollisionState','radius','colliderOffset',
                    'keyBulletCollisionInfos','collisionSize','colliderDir','freezeColliderRotX','freezeColliderRotY',
                    'freezeColliderRotZ','closeColliderCompensation') if k in fields}},
            'initialMovement':{k:fields[k] for k in ('bulletMoveType','bulletTargetType','speedType','speed','speedCurve','baseShooter','bulletAdGroundParameter',
                'startRotateSpeed','rotateAcceleratedSpeed','captureDistance','horizontal','shooterOffset','forceToDecoyTarget') if k in fields},
            'referencedBulletIds':dependencies,'runtimeReady':False})
        queue.extend(i for i in dependencies if i not in seen)
    def references(value):
        if isinstance(value,dict):
            if 'assetPath' in value and 'localId' in value and not value.get('null'):
                yield value['assetPath']+'|'+str(value['localId'])
            else:
                for v in value.values():yield from references(v)
        elif isinstance(value,list):
            for v in value:yield from references(v)
    pending=list(resolved.values())
    while pending:
        node=pending.pop()
        for key in references(node['data']):
            if read_current and key not in by_key and '/Battle/Element/' in key:
                if not read_current(key):issues.append({'sourceKey':key,'reason':'current-projectile-child-source-missing'})
            if key in by_key and key not in resolved:
                resolved[key]=by_key[key];pending.append(by_key[key])
    for node in resolved.values():supplement_vectors(node,reader)
    return {'build':build,'kind':'cn-hero-bullet-source','ownerKey':owner_key,'seeds':seeds,'bullets':bullets,'issues':issues,
        'elementSources':list(resolved.values()),'runtimeReady':False,
        **({'missingTargetEffects':missing_targets} if missing_targets else {})}


if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--root',type=Path,default=Path('work/cb3-cn-0306'))
    p.add_argument('--hero-dir',type=Path,required=True);p.add_argument('--schema',type=Path,required=True)
    a=p.parse_args();print(collect(a.root,a.hero_dir,a.schema))
