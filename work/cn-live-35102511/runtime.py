"""Project the live snapshot's native damage, switch and observed element records."""
import argparse
from pathlib import Path
import re

from prepare import BUILD, CONFIG, DEFAULT_BUILD, HERE, REPO, SNAPSHOT, sha
from catalogs import compact
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields
from client.semantic import read_json

DATA = REPO/'src/data'
MANIFEST = 'work/cn-live-35102511/source-manifest.json'
LIFECYCLE = 'work/cn-live-35102511/lifecycle-evidence.json'


def generate(root):
    def table(name): return read_json(root/'native-tables'/CONFIG/f'{name}.json')['rows']
    def emit(name,payload): compact(DATA/f'cn{BUILD}{name}.json',payload)
    intake=read_json(root/'intake.json')
    config=next(row for row in intake['decoded'] if row['assetPath'].endswith('/azurconfig.bytes'))
    blob=Path(config['output']).read_bytes()
    graph=AzurObjects(blob,VStrings(Path(intake['vstring']['path']).read_bytes()[4120:]))
    layout=read_json(root/'layout.json')
    reader=NativeFields(graph,layout['types'],layout['readers'],layout['enums'])
    kinds={'ConfigTChangePropertyElementParams','ConfigTDamageElementParams','ConfigTDotDamageElementParams'}
    elements, ids_by_type, mismatched_ids = {}, {}, {}
    for node in graph.by_key.values():
        if node['localId'] != 0: continue
        identity=graph.identity(node)
        match=re.search(r'/Battle/Element/Assets/ast_(\d+)[.]asset$',identity['assetPath'] or '')
        if not match: continue
        eid=int(match[1])
        ids_by_type.setdefault(node['type'],[]).append(eid)
        if node['type'] not in kinds: continue
        value=reader.object(node['pointer'], node['type'])
        if value['fields']['elementConfigId']!=eid:
            mismatched_ids[eid]=value['fields']['elementConfigId']
            continue
        if eid in elements:
            raise ValueError(f'Ambiguous element {eid}')
        fields=value['fields']
        names={'elementConfigId','elementNameVS','types','formulaParams','snapshot','attributeID',
            'calculateType','changeType','checkType','defaultPropertyTags','defaultConditions',
            'changePeopertyConditionArrayDatas','specialPropertyType','time','frequency','frequencyType',
            'combineType','combineNumber','damageType','damageSourceType','damageElementalType',
            'elementCalFactor','armerPenetration','minimunHpValue','isLasting','mercy','hideDamage',
            'weakBreakDamageRate'}
        elements[eid]={'source':identity,'data':{'fields':{key:fields[key] for key in sorted(names & fields.keys())}}}

    [formulas]=[row['data']['array'] for row in read_json(root/'native-formula-objects.json')['objects'] if 'array' in row['data']]
    emit('ObservedElements',{'sourceSnapshotId':SNAPSHOT,'build':BUILD,'azurConfigSha256':sha(blob),
        'elements':dict(sorted(elements.items())),'formulas':[dict(row,build=BUILD) for row in formulas],
        'overrides':[row for row in table('skillsub_ele_value') if row['elementId'] in elements],
        'skillParents':{row['id']:row['parentSkill'] for row in table('skill')},
        'enemyElements':{row['id']:[int(i) for i in row['element'].split('|') if i] for row in table('enemy')},
        'restraint':read_json(DATA/f'cn{BUILD}EnemyCatalog.json')['restraint'],
        'nativeElementIdsByType':{key:sorted(value) for key,value in sorted(ids_by_type.items())},
        'mismatchedAssetElementIds':mismatched_ids})
    source=read_json(root/'supplemental-graphs.json')
    global_row=next(row for row in read_json(root/'default-objects.json')['objects']
        if row['assetPath'].endswith('/ast_globalbattleconfig.asset'))
    gc=global_row['data']
    [main]=[row for row in source['objects'] if row['name']=='ast_behavior_hero_main']
    nodes={row['$id']:row for row in main['graph']['nodes']}
    action_keys={'26':'WaitActiveSkillEnd','29':'Wait','30':'StopSkill','33':'EntityLeave'}
    for key,kind in action_keys.items():
        if nodes[key]['_action']['$type'].rsplit('.',1)[-1]!=kind:
            raise ValueError('The switch exit graph no longer matches the admitted path')
    roster=read_json(DATA/f'cn{BUILD}PlanningCatalog.json')['characters']
    hero_ids={row['characterId'] for row in roster}
    behavior={hero['id']:hero['leaveBehaviorId'] for hero in table('hero') if hero['id'] in hero_ids}
    if set(behavior.values())!={199001}:
        raise ValueError(f'Hero switching requires distinct graph routing: {behavior}')
    proofs=read_json(REPO/LIFECYCLE)['methods']
    lifecycle_contracts={}
    reference=read_json(DATA/'cn3217420RuntimeSources.json')
    for key,wanted in {
        'mainSkillLifecycle':('SubSkillPlayer.SetupFrameCount','SubSkillPlayer.ProcessFixedUpdateFrame',
            'SubSkillPlayer.HandleFrameUpdateFailure','SubSkillPlayer.Stop'),
        'inputControl':('InputIgnoreBehavior.Start','InputIgnoreBehavior.Update','InputIgnoreBehavior.End','InputIgnoreBehavior.SetIgnore'),
        'independentSkillLifecycle':('IndependentEntity.OnUpdate','SubSkillPlayer.Stop'),
    }.items():
        if not all(proofs[name]['equivalent'] for name in wanted):
            raise ValueError(f'Live behavior requires a different lifecycle contract: {key}')
        spec=reference[key]
        lifecycle_contracts[key]={**spec,'id':spec['id'].replace('3217420',BUILD),'evidence':LIFECYCLE}
    lifecycle_contracts['independentSkillLifecycle'].update(mechanicsBuild=BUILD,reviewedClientPackageBuild=BUILD)
    lifecycle_contracts['inputControl']['cameraScope']='正式版 enableWhenTimeline 随技能镜头添加屏蔽；镜头进入时点为参考值'
    xiaoyu=read_json(root/'heroes/cnCharacterSource_101010.json')
    [ray_bullet]=[row for row in xiaoyu['bulletGraph']['bullets'] if row['bulletId']==101010003]
    [ray_branch]=[row for row in ray_bullet['branches'] if row['index']==2]
    ray=ray_branch['conditions'][1]
    if ray['conditionType']['rawValue']!=18 or ray['useHeightCheck'] or ray['useBulletTarget']:
        raise ValueError('Live fixed-Boss obstacle ray needs a new scene contract')
    fixed_ray={'bulletId':ray_bullet['bulletId'],'branchIndex':ray_branch['index'],'conditionIndex':1,
        'conditionType':ray['conditionType']['rawValue'],'campType':ray['campType']['rawValue'],
        'collisionLayer':ray['eCollisionLayer'],'collisionEntityType':ray['collisionEntityType'],
        'distance':ray['rayCastDistance'],'policy':'fixed-boss-empty-obstacle-reference','geometryObserved':False}
    emit('RuntimeSources',{'sourceSnapshotId':SNAPSHOT,'dataBuild':BUILD,'mechanicsBuild':BUILD,
        **lifecycle_contracts,
        'fixedBossRay':fixed_ray,
        'nativeDamageGameTable':table('game'),
        'playerSwitch':{'id':f'cn-player-switch-{BUILD}','sourceSnapshotId':SNAPSHOT,'dataBuild':BUILD,
            'mechanicsBuild':BUILD,'rulesetId':'cn-pc-1.0.0.30','defaultPackageBuild':DEFAULT_BUILD,
            'defaults':{'maximumSwitchEnergy':gc['maximumSwitchEnergy'],'defaultSwitchEnergy':gc['defaultSwitchEnergy'],
                'switchEnergyRecoverSeconds':gc['switchEnergyRecoverTime'],'switchStateCooldownMs':gc['switchStateTime'],
                'formationDeadlineSeconds':1},
            'heroBehaviorById':behavior,'graphPolicy':'first-node-prime-reachable-current-world-no-ai-override',
            'defaultBehaviorId':199001,'activeGraph':main['source']['assetPath'].removeprefix('Assets/ResourcesAssets/'),
            'switchEnergyDelta':0,
            'exit':{'policy':'source-hero-main-no-leave-skill-reference',
                'sourceSlot':main['graph']['localBlackboard']['_variables']['LeaveSkill']['_value'],
                'waitActiveNode':'26','delayNode':'29','stopNode':'30','leaveNode':'33',
                'graphDelaySeconds':nodes['29']['_action']['waitTime']['_value'],
                'activeSkillTimeoutSeconds':6,'swapStateType':28,'fullCyclePoint':0,'startPoint':1,'endPoint':2},
            'dataEvidence':[MANIFEST,main['source'],global_row['source']]}})
    print(f'{len(elements)} native elements, {len(formulas)} formulas, {len(behavior)} switch profiles')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scratch',type=Path)
    args=parser.parse_args()
    generate(args.scratch.resolve())
