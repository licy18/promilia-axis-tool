"""Compile current fixed property equipment triggers, including cooldown/stack rules."""
import argparse,copy,gzip,json
from pathlib import Path


def describe_branches(objects, formula_programs, injected_sources=None):
    """Preserve unsupported branches for implementation; never admit a partial skill."""
    by_key={o['source']['assetPath']+'|'+o['source']['localId']:o for o in objects}
    if len(by_key)!=len(objects):raise ValueError('duplicate-compound-element-source')
    key=lambda ref:ref['assetPath']+'|'+ref['localId']
    injected=None if injected_sources is None else {key(ref) for ref in injected_sources}
    parents={}
    for parent in objects:
        if parent['source']['type']!='ConfigTTriggerElementParams':continue
        for phase in ('triggerEffectList','zeroEffectList','finishEffectList'):
            for ordinal,effect in enumerate(parent['data']['fields'].get(phase,[])):
                ref=effect['fields']['targetElementUID']
                if ref.get('null'):continue
                parents.setdefault(key(ref),[]).append({'source':parent['source'],'phase':phase,'effectOrdinal':ordinal})
    result=[]
    for obj in objects:
        if obj['source']['type']!='ConfigTTriggerElementParams':continue
        f=obj['data']['fields'];conditions=[];children=[];needs=[]
        timer=f['triggerType']['rawValue']==0
        incoming=parents.get(key(obj['source']),[])
        if incoming:needs.append('nested-trigger-instance-lifecycle')
        if f['triggerTargetType']['rawValue'] not in (0,2):needs.append('native-registration-target-binding')
        if f['duration']!=-1:needs.append('temporary-trigger-expiry-and-unregister')
        if timer:needs.append('native-timer-attempt-lifecycle')
        if not timer and f['triggerCounter']!=-1:needs.append('finite-event-counter-and-finish-lifecycle')
        for condition in f['triggerConditionList']:
            c=copy.deepcopy(condition['fields'])
            if c['conditionParam1']==10000:
                program=formula_programs.get(c['conditionParam2'])
                c['nativeFormula']=program
                c['formulaParameters']=f['formulaParams']['fields']['formulaParamValues']
                c['entityOperands']=[]
                for item in (program or {}).get('formula',[]):
                    if item['elementType']!=1:continue
                    operand=copy.deepcopy(item)
                    # CalcAttributeValue 5c68e18 negates a negative customInt,
                    # then passes that zero-based index to GetFunctionParams.
                    if item['customInt']<0:
                        index=-item['customInt']
                        operand['parameterIndex']=index
                        operand['resolvedCustomInt']=c['formulaParameters'][index] if index<len(c['formulaParameters']) else None
                    if item['typeInt']==-1:
                        element_id=operand.get('resolvedCustomInt',item['customInt'])
                        operand['localElementSources']=[o['source'] for o in objects if o['data']['fields']['elementConfigId']==element_id]
                        operand['requiresExternalElementState']=not bool(operand['localElementSources'])
                    c['entityOperands'].append(operand)
                needs.append('native-formula-condition-entity-binding')
            conditions.append(c)
        for effect in f['triggerEffectList']:
            e=effect['fields'];ref=e['targetElementUID'];child=by_key.get(ref['assetPath']+'|'+ref['localId'])
            item={'reference':ref,'targetType':e['targetType']['rawValue'],'effectType':e['effectType']['rawValue']}
            if child:
                cf=child['data']['fields']
                item.update(source=child['source'],elementId=cf['elementConfigId'],
                    combineType=cf.get('combineType',{}).get('rawValue'),durationMs=cf.get('time',cf.get('duration')),
                    formula=cf.get('formulaParams',{}).get('fields'))
                if item['combineType']==5:item['combineAdmission']='block-existing-instance'
                if child['source']['type']=='ConfigTTriggerElementParams':needs.append('nested-trigger-instance-lifecycle')
                if child['source']['type']=='ConfigTShieldElementParams':needs.append('actor-shield-grant-and-settlement')
            else:needs.append('missing-effect-reference')
            children.append(item)
        result.append({'source':obj['source'],'elementId':f['elementConfigId'],
            'injectedByControl':None if injected is None else key(obj['source']) in injected,
            'parentTriggerEdges':incoming,
            'registrationTargetType':f['triggerTargetType']['rawValue'],
            'triggerParam1':f['triggerParam1'],'triggerParam2':f['triggerParam2'],
            'combineType':f['combineType']['rawValue'],'clearType':f['clearType']['rawValue'],
            'exitBattleClear':f['exitBattleClear'],'deleteChildrenOnReset':f['deleteChildElement'],
            'triggerKind':'timer' if timer else 'event','eventType':None if timer else f['triggerParam1'],
            'intervalMs':f['triggerInv'],'eventCounter':f['triggerCounter'],'timerFrequency':f['triggerFrequency'],
            'timerIntervalMs':f['triggerParam2'] if timer else None,
            'intervalTimes':f['triggerIntervalTimes'],'durationMs':f['duration'],'firstFrame':f['timeExeFirstFrame'],
            'conditionMode':f['triggerConditionType']['rawValue'],'conditions':conditions,'effects':children,
            'pendingCapabilities':list(dict.fromkeys(needs))})
    return result


def compile_enemy_break_listener(objects):
    """Current timer -> temporary AllEnemy listener -> enemy DEF leaf.

    Cover replaces the listener; executor-local reset cannot delete its enemy leaf.
    Keep this shape narrow until other nested target/lifecycle paths are bound.
    """
    if len(objects)!=3:return None
    triggers=[o for o in objects if o['source']['type']=='ConfigTTriggerElementParams']
    leaves=[o for o in objects if o['source']['type']=='ConfigTChangePropertyElementParams']
    if len(triggers)!=2 or len(leaves)!=1:return None
    parents=[o for o in triggers if o['data']['fields']['triggerType']['rawValue']==0]
    if len(parents)!=1:return None
    parent=parents[0];child=next(o for o in triggers if o is not parent);leaf=leaves[0]
    p,c,l=(o['data']['fields'] for o in (parent,child,leaf))
    for f,target in ((p,child),(c,leaf)):
        formula=f['formulaParams']['fields']
        if (f['triggerConditionList'] or f['zeroEffectList'] or f['finishEffectList'] or
            f['zeroTriggerConditionList'] or f['finishTriggerConditionList'] or f['snapshot'] or
            f['triggerCounter']!=-1 or f['triggerFrequency']!=0 or f['triggerIntervalTimes']!=0 or
            f['combineType']['rawValue']!=3 or not f['deleteChildElement'] or len(f['triggerEffectList'])!=1 or
            formula['function_1']!=1 or formula['function_2']!=0 or formula['formulaParamValues'][6]!=10000):return None
        e=f['triggerEffectList'][0]['fields'];ref=e['targetElementUID']
        if (e['effectType']['rawValue']!=0 or e['targetType']['rawValue']!=0 or ref.get('null') or
            (ref['assetPath'],ref['localId'])!=(target['source']['assetPath'],target['source']['localId'])):return None
    if (p['triggerParam1']!=1 or p['triggerParam2']!=1000 or p['triggerInv']!=17 or p['duration']!=-1 or
        p['triggerTargetType']['rawValue']!=0 or p['clearType']['rawValue']!=0 or p['exitBattleClear'] or not p['timeExeFirstFrame'] or
        c['triggerType']['rawValue']!=1 or c['triggerParam1']!=27 or c['triggerInv']!=0 or c['duration']!=1100 or
        c['triggerTargetType']['rawValue']!=17 or c['triggerTargetParam1'] or c['triggerTargetParam2'] or
        c['clearType']['rawValue']!=66 or not c['exitBattleClear']):return None
    fp=l['formulaParams']['fields']
    if (l['attributeID']['rawValue']!=3 or l['calculateType']['rawValue']!=2 or l['changeType']['rawValue']!=0 or
        l['specialPropertyType']['rawValue']!=0 or l['combineType']['rawValue']!=3 or l['clearType']['rawValue']!=0 or
        l['time']!=24000 or l['frequency'] or l['snapshot'] or l['exitBattleClear'] or l['defaultPropertyTags'] or
        l['defaultConditions'] or l['changePeopertyConditionArrayDatas'] or fp['function_1']!=1 or fp['function_2']!=3 or
        fp['formulaParamValues'][6]!=10000):return None
    def rule(o):
        f=o['data']['fields']
        return {'source':o['source'],'eventType':f['triggerParam1'],'conditionMode':0,'conditions':[],
            'cooldownMs':f['triggerInv'],'initialLastTriggerSeconds':-1111,'counterLimit':-1,'sourceFrequency':0,
            'registrationTargetType':f['triggerTargetType']['rawValue'],'deleteChildrenOnReset':True,
            'clearOnExitBattle':bool(f['exitBattleClear'])}
    a,b=rule(parent),rule(child)
    a.update(triggerKind='timer-attempt',eventType=None,timerIntervalMs=p['triggerParam2'],timerFirstFrame=True,
        effects=[{'kind':'enemy-break-listener','source':child['source'],'durationMs':c['duration']}])
    b.update(triggerKind='event',temporaryListener=True,effects=[{'source':leaf['source'],'elementId':l['elementConfigId'],
        'targetType':0,'durationMs':l['time'],'clearType':0,'stackMode':'replace','maxStacks':1,'clearOnOwnerDeath':False,
        'modifiers':[{'kind':'battle-property','attributeId':3,'bucket':'dynamicPercent',
            'valueRaw':fp['formulaParamValues'][0],'propertyTags':[],'scaleWithStacks':False}]}])
    return [a,b]


def compile_owned_property_buff(objects, *, build='2160028'):
    """Finite Self Buff owns one permanent property; the native queue executes it.

    Preserve all three identities instead of flattening the timed parent.
    Other nested graphs keep their existing unsupported diagnostics.
    """
    if len(objects)!=3:return None
    typed={o['source']['type']:o for o in objects}
    if set(typed)!={'ConfigTTriggerElementParams','ConfigTBuffElementParams','ConfigTChangePropertyElementParams'}:return None
    trigger,buff,child=(typed[k] for k in ('ConfigTTriggerElementParams','ConfigTBuffElementParams','ConfigTChangePropertyElementParams'))
    t,b,c=(o['data']['fields'] for o in (trigger,buff,child))
    after=t['triggerParam1']==2
    stacked=t['triggerParam1']==5 and b['combineType']['rawValue']==4
    clear=0 if after or stacked else 74
    attribute=c['attributeID']['rawValue'] if stacked or after else 222
    if after and attribute not in ((54,59) if build=='3217420' else (54,)):return None
    tags=[] if after or stacked else [301]
    combine=4 if stacked else 3
    same=lambda ref,o:not ref.get('null') and (ref['assetPath'],ref['localId'])==(o['source']['assetPath'],o['source']['localId'])
    if (t['triggerType']['rawValue']!=1 or t['triggerParam1'] not in (2,5) or t['triggerTargetType']['rawValue']!=0 or
        t['triggerConditionType']['rawValue']!=0 or t['triggerCounter']!=-1 or t['triggerInv']!=0 or t['duration']!=-1 or
        t['combineType']['rawValue']!=3 or t['clearType']['rawValue']!=0 or t['inheritType']['rawValue']!=0 or
        t['triggerIntervalTimes']!=0 or t['snapshot'] or t['deleteChildElement'] or
        t['zeroEffectList'] or t['finishEffectList'] or t['zeroTriggerConditionList'] or t['finishTriggerConditionList'] or
        len(t['triggerConditionList'])!=1 or len(t['triggerEffectList'])!=1):return None
    condition=t['triggerConditionList'][0]['fields'];effect=t['triggerEffectList'][0]['fields']
    if after:
        # CheckElementTypeChecker reads only conditionParam2. Preserve the
        # unused serialized fields; none becomes an extra dispatch condition.
        if condition['conditionParam1']!=8:return None
    elif (not isinstance(condition['conditionParam2'],int) or condition['conditionParam2']<=0 or
          condition!={'conditionParamList':[],'conditionParam1':11,'conditionParam2':condition['conditionParam2'] if stacked else 22,
                      'conditionParam3':0,'conditionParam4':0}):return None
    if (effect['effectType']['rawValue']!=0 or effect['targetType']['rawValue']!=0 or not same(effect['targetElementUID'],buff) or
        effect['considerInterrupt'] or any(effect[k] for k in ('param1','param2','param3','param4','param5','fParam1','bParam1','bParam2','bParam3'))):return None
    if (b['combineType']['rawValue']!=combine or b['clearType']['rawValue']!=clear or b['inheritType']['rawValue']!=0 or
        b['executeTargetType']['rawValue']!=0 or b['time']<=0 or b['frequency']!=0 or b['snapshot'] or b['pauseWhenExecutorLeave'] or
        len(b['injectElementDataList'])!=1 or not same(b['injectElementDataList'][0],child) or
        any(b[k] for k in ('notDelElementDataList','injectElementList','notDelElementList','conditionElements','elementEffectsList','cancelWithTags'))):return None
    if (c['attributeID']['rawValue']!=attribute or c['calculateType']['rawValue']!=1 or c['defaultPropertyTags']!=tags or
        c['changeType']['rawValue']!=0 or c['checkType']['rawValue']!=0 or c['specialPropertyType']['rawValue']!=0 or
        c['combineType']['rawValue']!=combine or c['clearType']['rawValue']!=clear or c['inheritType']['rawValue']!=0 or
        c['executeTargetType']['rawValue']!=0 or c['time']!=-1 or (not after and not stacked and c['frequency']!=0) or c['frequencyType']['rawValue']!=0 or c['snapshot'] or
        any(c[k] for k in ('defaultConditions','changePeopertyConditionArrayDatas','cancelWithTags'))):return None
    if stacked and (not isinstance(b['combineNumber'],int) or b['combineNumber']<1 or not isinstance(c['combineNumber'],int) or
                    c['combineNumber']!=b['combineNumber'] or attribute<=0 or c['mutuallyExclusiveId']!=0):return None
    for f,formula in ((t,5),(b,0),(c,5)):
        p=f['formulaParams']['fields']
        if p['function_1']!=1 or p['function_2']!=formula or p['formulaParamValues'][6]!=10000:return None
    rule={'source':trigger['source'],'eventType':t['triggerParam1'],'triggerKind':'event','conditionMode':0,'conditions':[condition],
        'cooldownMs':0,'initialLastTriggerSeconds':-1111,'registrationTargetType':0,'counterLimit':-1,
        'sourceFrequency':t['triggerFrequency'],'deleteChildrenOnReset':False,'clearOnExitBattle':False,
        'effects':[{'kind':'native-owned-buff','source':buff['source'],'elementId':b['elementConfigId'],'targetType':0,
            'durationMs':b['time'],'clearType':clear,'stackMode':'stack' if stacked else 'replace','maxStacks':b['combineNumber'] if stacked else 1,
            'children':[{'source':child['source'],'elementId':c['elementConfigId'],'durationMs':None,'clearType':clear,
                **({'stackMode':'stack','maxStacks':c['combineNumber']} if stacked else {}),
                'frequency':c['frequency'],'frequencyType':c['frequencyType']['rawValue'],'countEventPolicy':'native-combat-events-only-reference',
                'modifiers':[{'kind':'battle-property','attributeId':attribute,'bucket':'dynamicExtra','propertyTags':tags,
                    'valueRaw':c['formulaParams']['fields']['formulaParamValues'][0],'scaleWithStacks':stacked}]}]}]}
    return {'rules':[rule],'nativeOwnedBuff':{'policy':'source-self-owned-buff-after-damage-reference' if after else 'source-self-owned-buff-before-skill-reference',
        'rootSource':trigger['source'],'elementSources':[o['source'] for o in (trigger,buff,child)]}}


def is_native_overlying_team_shield(fields, *, build='2160028'):
    p=fields.get('formulaParams',{}).get('fields',{})
    params=p.get('formulaParamValues',[])
    return (fields.get('teamShield') is True and fields.get('calculateType',{}).get('rawValue')==0 and
            fields.get('combineType',{}).get('rawValue')==4 and fields.get('combineMaxShieldFuncId')==263 and
            all(fields[k]['rawValue']==0 for k in ('clearType','inheritType','executeTargetType')) and
            fields.get('elementType',{}).get('rawValue')==7 and not fields.get('snapshot') and not fields.get('cancelWithTags') and
            fields.get('mutuallyExclusiveId')==fields.get('stateType')==0 and fields.get('shieldParams') and
            (len(fields['shieldParams'])==1 or len(fields['shieldParams'])%2==0) and
            p.get('function_1') in ((108,305) if build=='3217420' else (108,)) and p.get('function_2')==12 and len(params)>=3 and
            params[0]>=0 and params[1] in (-1,114514) and params[2]>0)


def compile_live_layer_control(child, objects):
    """Bind an authored self LayerControl to its ordered property children."""
    fields=child['data']['fields']
    formula=fields['formulaParams']['fields']
    count=formula['formulaParamValues'][0]
    if (fields['injectType']!=0 or fields['executeTargetType']['rawValue']!=0 or
            fields['injectElementList'] or fields['intParams'] or fields['types'] or
            formula['function_1']!=1 or formula['function_2']!=5 or formula['formulaParamValues'][6]!=10000 or
            not isinstance(count,int) or count<=0):
        return None
    effects=[]
    for ref in fields['injectElementDataList']:
        node=objects.get(ref['assetPath']+'|'+ref['localId'])
        if node is None or node['source']['type']!='ConfigTChangePropertyElementParams':
            return None
        leaf=node['data']['fields']
        params=leaf['formulaParams']['fields']
        if (leaf['combineType']['rawValue']!=4 or leaf['combineNumber']<1 or leaf['time']<=0 or
                leaf['clearType']['rawValue']!=0 or leaf['inheritType']['rawValue']!=0 or
                leaf['changeType']['rawValue']!=0 or leaf['calculateType']['rawValue']!=1 or
                leaf['defaultConditions'] or leaf['changePeopertyConditionArrayDatas'] or
                params['function_1']!=1 or params['function_2']!=5 or params['formulaParamValues'][6]!=10000):
            return None
        effects.append({'source':node['source'],'elementId':leaf['elementConfigId'],'targetType':0,
            'durationMs':leaf['time'],'clearType':0,'stackMode':'stack','maxStacks':leaf['combineNumber'],
            'stackDelta':count,'clearOnOwnerDeath':False,
            'modifiers':[{'kind':'battle-property','attributeId':leaf['attributeID']['rawValue'],
                'bucket':'dynamicExtra','valueRaw':params['formulaParamValues'][0],
                'propertyTags':leaf['defaultPropertyTags'],'scaleWithStacks':True}]})
    if not effects or len({effect['elementId'] for effect in effects})!=len(effects):
        return None
    return {'kind':'native-layer-control','source':child['source'],'elementId':fields['elementConfigId'],
        'targetType':0,'stackDelta':count,'effects':effects}


def compile_effects(source,*,source_exit_reference=False):
    build=source['build']
    if build not in ('2160028','3217420','35102511'): raise ValueError('current source build required')
    # Serialized intake maps have JSON string keys; in-process table readers
    # use numeric IDs. Both must bind the same authored formula program.
    source={**source,'formulaPrograms':{int(k):v for k,v in source.get('formulaPrograms',{}).items()}}
    sets=[]
    for group in source['sets']:
        owned=compile_owned_property_buff(group['objects'],build=build)
        if owned:
            sets.append({'setId':group['setId'],'skillId':group['skillId'],**owned,'issues':[],'supported':True})
            continue
        nested=compile_enemy_break_listener(group['objects'])
        if nested:
            sets.append({'setId':group['setId'],'skillId':group['skillId'],'rules':nested,'issues':[],'supported':True})
            continue
        objects={o['source']['assetPath']+'|'+o['source']['localId']:o for o in group['objects']}
        rules=[];issues=[]
        for obj in group['objects']:
            if obj['source']['type']!='ConfigTTriggerElementParams': continue
            f=obj['data']['fields']; rule={'source':obj['source'],'eventType':f['triggerParam1'],
                'conditionMode':f['triggerConditionType']['rawValue'],
                'conditions':[c['fields'] for c in f['triggerConditionList']], 'effects':[],
                'cooldownMs':f['triggerInv'],'initialLastTriggerSeconds':-1111,
                'registrationTargetType':f['triggerTargetType']['rawValue'],
                'counterLimit':1 if f['triggerCounter']==0 else f['triggerCounter'],'sourceFrequency':f['triggerFrequency'],
                'deleteChildrenOnReset':f['deleteChildElement'],
                'clearOnExitBattle':bool(f['clearType']['rawValue']&64 or f['exitBattleClear'])}
            timed_property=(obj['source']['assetPath'],obj['source']['localId']) in source.get('nativeTimePropertyRoots',())
            acquisition=source.get('nativeHeroAcquisitionReference') and rule['eventType'] in (9,40)
            timer=(f['triggerType']['rawValue']==0 and f['triggerParam1']==1 and f['triggerInv']==0 and
                   f['triggerFrequency']==0 and (f['timeExeFirstFrame'] or timed_property))
            rule['triggerKind']='timer-attempt' if timer else 'event'
            if timer:
                rule['eventType']=None;rule['counterLimit']=-1
                rule['timerIntervalMs']=f['triggerParam2']
                rule['timerFirstFrame']=f['timeExeFirstFrame']
                if f['triggerParam2']<0:issues.append({'elementId':f['elementConfigId'],'reason':'negative-timer-interval'})
            if not timer and not acquisition and rule['eventType'] not in (1,2,4,5,6,10,25,34,44):
                issues.append({'elementId':f['elementConfigId'],'reason':'native-event-binding-pending'});continue
            finite_damage_window=(rule['eventType']==2 and f['duration']>0 and
                (obj['source']['assetPath'],obj['source']['localId']) in source.get('nativeDamageWindowChildren',()))
            if ((f['triggerType']['rawValue']!=1 and not timer) or f['triggerInv']<0 or
                f['triggerCounter']< -1 or f['triggerIntervalTimes'] not in (0,1) or f['zeroEffectList'] or f['finishEffectList'] or
                f['duration']!=-1 and not finite_damage_window or f['triggerTargetType']['rawValue'] not in (0,2) or f['clearType']['rawValue'] not in (0,2,66)):
                issues.append({'elementId':f['elementConfigId'],'reason':'counter-cooldown-or-extra-phase'});continue
            if rule['conditionMode'] not in (0,1) or any(c['conditionParam1'] not in (6,8,11,12,13,14,10000) or
                (c['conditionParam1']==6 and ((rule['eventType']!=6 and not (rule['eventType']==2 and source.get('nativeDamageSlotReference'))) or
                    not isinstance(c['conditionParam2'],int) or c['conditionParam2']<0)) or
                (c['conditionParam1']==14 and (c['conditionParam2']!=(0 if rule['eventType']==9 else 2) if acquisition else
                    rule['eventType']!=10 or c['conditionParam2']!=0)) or
                (c['conditionParam1']==13 and rule['eventType'] not in (1,2,10,25) and not (acquisition and rule['eventType']==9)) or
                c['conditionParamList'] or (c['conditionParam3'] and not (build=='3217420' and c['conditionParam1']==8)) or
                c['conditionParam4'] for c in rule['conditions']):
                issues.append({'elementId':f['elementConfigId'],'reason':'condition-semantics'});continue
            for c in rule['conditions']:
                # CheckElementIdChecker casts IElementTrigger_Element, which
                # ElementTriggerData_Damage also implements. It is not limited
                # to acquired-element notifications (current native 1608fb0).
                if c['conditionParam1']==13 and rule['eventType'] in (1,2,25):
                    c['eventElementSource']='damage-element'
                if c['conditionParam1']!=10000:continue
                program=source.get('formulaPrograms',{}).get(c['conditionParam2'])
                parameters=f['formulaParams']['fields']['formulaParamValues'];queries={};native_queries={}
                if program:
                    for operand in program['formula']:
                        if operand['elementType']!=1:continue
                        index=-operand['customInt']
                        direct=timer and timed_property and operand['customInt']>0
                        if operand['targetType']!=1 or operand['typeInt']!=-1 or operand['prefix']!=1 or operand['isFilter'] or not (direct or 0<index<len(parameters)):break
                        element_id=operand['customInt'] if direct else parameters[index]
                        candidates=[o for o in group['objects'] if o['data']['fields']['elementConfigId']==element_id]
                        external=[o for o in source.get('nativeOwnerElementDefinitions',[]) if
                            o['source']['type']=='ConfigTStackElementParams' and o['data']['fields']['elementConfigId']==element_id]
                        if build=='35102511' and rule['eventType']==1 and len(external)==1 and all(
                                item['source']==external[0]['source'] for item in candidates):
                            native_queries[str(index)]={'policy':'source-native-self-common-layer-reference',
                                'elementId':element_id,'source':external[0]['source']}
                            continue
                        if len(candidates)==1:
                            queries[str(index)]=candidates[0]['source']
                            continue
                        if len(candidates)!=0 or len(external)!=1:break
                        native_queries[str(index)]={'policy':'source-native-self-common-layer-reference',
                            'elementId':element_id,'source':external[0]['source']}
                    else:
                        if queries or native_queries:
                            c.update(nativeFormula=program,formulaParameters=parameters,layerQueries=queries)
                            if native_queries:c['nativeOwnerQueries']=native_queries
                            continue
                issues.append({'elementId':f['elementConfigId'],'reason':'formula-condition-entity-binding'})
            for effect in f['triggerEffectList']:
                e=effect['fields'];ref=e['targetElementUID'];key=ref['assetPath']+'|'+ref['localId'];child=objects.get(key)
                target_type=e['targetType']['rawValue']
                if (build=='35102511' and rule['eventType']==1 and target_type==0 and
                        e['effectType']['rawValue']==0 and child is not None and
                        child['source']['type']=='ConfigTLayerControlElementParams'):
                    layer=compile_live_layer_control(child,objects)
                    if layer:
                        rule['effects'].append(layer)
                        continue
                team_shield=child is not None and child['source']['type']=='ConfigTShieldElementParams'
                player_shield=build=='3217420' and team_shield and target_type==100
                if e['effectType']['rawValue']!=0 or (target_type not in (0,1,15) and not player_shield) or child is None or child['source']['type'] not in ('ConfigTChangePropertyElementParams','ConfigTSpElementParams','ConfigTDamageElementParams','ConfigTShieldElementParams'):
                    issues.append({'elementId':f['elementConfigId'],'reason':'effect-target-or-type'});continue
                cf=child['data']['fields'];mods=[]
                if team_shield:
                    if (not source.get('nativeTeamShieldReference') or not is_native_overlying_team_shield(cf,build=build) or
                        rule['eventType']!=5 or rule['registrationTargetType']!=0 or rule['counterLimit']!=-1 or
                        (target_type!=0 and not player_shield) or
                        not rule['conditions'] or any(c['conditionParam1']!=11 or c['conditionParam2']<=0 for c in rule['conditions'])):
                        issues.append({'elementId':cf['elementConfigId'],'reason':'native-team-shield-shape'});continue
                    shield_formula=cf['formulaParams']['fields']
                    rule['effects'].append({'kind':'native-team-shield','source':child['source'],'elementId':cf['elementConfigId'],'targetType':target_type,
                        'formulaId':shield_formula['function_1'],'durationFormulaId':shield_formula['function_2'],
                        'maximumFormulaId':cf['combineMaxShieldFuncId'],'formulaParameters':list(shield_formula['formulaParamValues'])})
                    continue
                if child['source']['type']=='ConfigTDamageElementParams':
                    fp=cf['formulaParams']['fields']
                    before=(rule['eventType']==5 and rule['conditionMode']==1 and len(rule['conditions'])==2 and
                        {(c['conditionParam1'],c['conditionParam2']) for c in rule['conditions']}=={(11,22),(11,8)} and fp['function_2']==108)
                    after=(rule['eventType']==6 and rule['conditionMode']==0 and len(rule['conditions'])==1 and
                        (rule['conditions'][0]['conditionParam1'],rule['conditions'][0]['conditionParam2'],fp['function_2']) in ((11,8,104),(11,3,108)))
                    if (not (before or after) or rule['registrationTargetType']!=0 or e['targetType']['rawValue']!=15 or
                        cf['damageType']['rawValue']!=5 or cf['snapshot'] or cf['isLasting'] or cf['executeTargetType']['rawValue']!=0 or
                        cf['minimunHpValue']!=0 or cf['recoverSP']!=0 or
                        cf['damageSourceType']['rawValue']!=0 or cf['clearType']['rawValue']!=0 or cf['inheritType']['rawValue']!=0 or
                        fp['function_1']!=1 or fp['formulaParamValues'][6]!=10000 or fp['formulaParamValues'][0]<0):
                        issues.append({'elementId':cf['elementConfigId'],'reason':'party-skill-healing-shape'});continue
                    rule['effects'].append({'kind':'native-heal','source':child['source'],'elementId':cf['elementConfigId'],
                        'targetType':15,'formulaId':fp['function_2'],'formulaParameters':list(fp['formulaParamValues'])})
                    continue
                if child['source']['type']=='ConfigTSpElementParams':
                    fp=cf['formulaParams']['fields']
                    after_get=(source.get('nativeAfterGetSpReference') and rule['eventType']==10 and rule['registrationTargetType']==0 and
                        f['triggerCounter']==-1 and f['triggerIntervalTimes']==1 and f['triggerInv']==0 and f['clearType']['rawValue']==0 and
                        any(c['conditionParam1'] in (8,14) for c in rule['conditions']) and
                        all(c['conditionParam1'] in (8,13,14) for c in rule['conditions']) and fp['function_2'] in (3,5))
                    enhanced=(build=='3217420' and cf['enhanceable'] and (after_get or rule['eventType']==44) and fp['function_2'] in (3,5))
                    native_amount=after_get or enhanced
                    # Ordinary SP does not read slot. The legacy literal amount
                    # profile remains restricted; current Get uses its raw leaf.
                    if (e['targetType']['rawValue']!=0 or cf['enhanceable'] and not enhanced or (not native_amount and cf['slot']!=-1) or
                        any(cf[k]['rawValue']!=0 for k in ('recoverType','recoverTagType','shareType','petShareType','mainPetShareType','cdRecoveryType')) or
                        fp['function_1']!=1 or (not native_amount and fp['function_2']!=5) or fp['formulaParamValues'][6]!=10000 or fp['formulaParamValues'][0]<0):
                        issues.append({'elementId':cf['elementConfigId'],'reason':'sp-formula-or-sharing'});continue
                    rule['effects'].append({'source':child['source'],'elementId':cf['elementConfigId'],'targetType':0,
                        **({'kind':'native-sp','formulaId':fp['function_2'],'formulaParameters':list(fp['formulaParamValues'])} if native_amount else
                           {'kind':'direct-sp','amount':fp['formulaParamValues'][0]})})
                    continue
                combine=cf['combineType']['rawValue']
                source_clear=(source_exit_reference and rule['eventType'] in (2,5) and rule['registrationTargetType']==0 and
                    e['targetType']['rawValue']==0 and cf['clearType']['rawValue']==74 and combine==3 and
                    cf['inheritType']['rawValue']==0 and cf['frequency']==0 and not cf['snapshot'])
                if combine not in (3,4,5) or (combine==4 and cf['combineNumber']<=0) or cf['time']<=0 or cf['defaultConditions'] or (cf['clearType']['rawValue'] not in (0,2,64,66) and not source_clear):
                    issues.append({'elementId':cf['elementConfigId'],'reason':'stack-or-condition'});continue
                fp=cf['formulaParams']['fields']
                if fp['function_1']!=1 or fp['formulaParamValues'][6]!=10000:
                    issues.append({'elementId':cf['elementConfigId'],'reason':'effect-probability'});continue
                candidates=[(cf,fp['function_2'],fp['formulaParamValues'],cf['defaultPropertyTags'])]
                valid=True
                for nested in cf['changePeopertyConditionArrayDatas']:
                    nf=nested['fields']
                    if nf['conditions']: valid=False;break
                    p=nf['changeProperty']['fields'];candidates.append((p,p['functionId'],p['functionParams'],p['propertyTags']))
                for p,formula,params,tags in candidates:
                    calc=p['calculateType']['rawValue']
                    fractional_extra=formula==3 and calc==1 and p['attributeID']['rawValue']==231
                    # The existing actor-property collector scales both ATK and
                    # mastery percentage buckets by the actual effect stacks.
                    # Keep other percentage-stack properties pending until their
                    # consuming calculation path has equivalent source evidence.
                    if p['changeType']['rawValue']!=0 or p['specialPropertyType']['rawValue']!=0 or ((formula,calc) not in ((5,1),(3,2)) and not fractional_extra) or (combine==4 and calc!=1 and p['attributeID']['rawValue'] not in (1,229)):
                        valid=False;break
                    modifier={'kind':'battle-property','attributeId':p['attributeID']['rawValue'],
                        'bucket':'dynamicExtra' if calc==1 else 'dynamicPercent','valueRaw':params[0],'propertyTags':tags,
                        'scaleWithStacks':combine==4}
                    if fractional_extra:
                        program=source.get('formulaPrograms',{}).get(3)
                        if not program:valid=False;break
                        modifier.update(nativeFormula=program,formulaParameters=params,requiresRawPropertyBaseline=True)
                    mods.append(modifier)
                if not valid: issues.append({'elementId':cf['elementConfigId'],'reason':'property-formula-or-conditions'});continue
                rule['effects'].append({'source':child['source'],'elementId':cf['elementConfigId'],
                    'targetType':e['targetType']['rawValue'],'durationMs':cf['time'],'clearType':cf['clearType']['rawValue'],
                    'stackMode':{3:'replace',4:'stack',5:'block'}[combine],'maxStacks':cf['combineNumber'] if combine==4 else 1,
                    'clearOnOwnerDeath':bool((cf['clearType']['rawValue']&2) or (f['clearType']['rawValue']&2 and f['deleteChildElement'])),
                    **({'sourceClearPolicy':'source-owner-clear-flags-reference'} if source_clear else {}),
                    'modifiers':mods})
            rules.append(rule)
        sets.append({'setId':group['setId'],'skillId':group['skillId'],'rules':rules,'issues':issues,
                     'supported':bool(rules) and not issues and all(r['effects'] for r in rules)})
    return {'kind':'cn-equipment-event-effects','build':build,'sets':sets,
            'inputContract':'explicit-native-event-stream','runtimeReadyWithoutEvents':False}


def collect_graphs(root):
    load=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
    cultivation=load(root/'native-cultivation.json')
    for report in (cultivation,load(root/'native-effects-2160028-v6/report.json'),load(root/'source-contracts-2160028-v5/report.json')):
        if str(report['build'])!='2160028':raise ValueError('equipment source build mismatch')
    controls={r['skillId']:r for r in load(root/'source-contracts-2160028-v5/controls.json')}
    nodes={}
    with gzip.open(root/'native-effects-2160028-v6/effects.jsonl.gz','rt',encoding='utf-8') as stream:
        for line in stream:
            node=json.loads(line);nodes[node['source']['assetPath']+'|'+node['source']['localId']]=node
    sets=[]
    for row in cultivation['tables']['accessory_set']:
        for token in row['skill'].split('|'):
            pieces,skill=map(int,token.split('#'))
            if pieces!=4:continue
            control=controls[skill]
            sets.append({'setId':row['id'],'pieces':pieces,'skillId':skill,
                'objects':[nodes[k] for k in control['objectKeys'] if k in nodes],'runtimeReady':False})
    return {'build':'2160028','sets':sets}


def apply_grade_overrides(objects, overrides, *, build='2160028'):
    """BaseElement.FunctionParams: dictionary[index+1], otherwise source value.

    InitTotalTime keeps source duration for overrideDuration==0. Nested
    property formula parameter ownership is not covered by this compiler.
    """
    result=copy.deepcopy(objects);seen=set()
    for row in overrides:
        element_id=row['elementId']
        if element_id in seen:raise ValueError('duplicate-level-element-override')
        seen.add(element_id)
        matches=[o for o in result if o['data']['fields']['elementConfigId']==element_id]
        if len(matches)!=1:raise ValueError('ambiguous-or-missing-override-element')
        obj=matches[0];fields=obj['data']['fields']
        healing=(obj['source']['type']=='ConfigTDamageElementParams' and fields.get('damageType',{}).get('rawValue')==5 and
                 fields.get('formulaParams',{}).get('fields',{}).get('function_2') in (104,108))
        team_shield=obj['source']['type']=='ConfigTShieldElementParams' and is_native_overlying_team_shield(fields,build=build)
        if (obj['source']['type'] not in ('ConfigTChangePropertyElementParams','ConfigTSpElementParams') and not healing and not team_shield) or fields.get('changePeopertyConditionArrayDatas'):
            raise ValueError('override-element-formula-ownership')
        params=fields['formulaParams']['fields']['formulaParamValues'];indices=set()
        for token in row['valueParam'].split('|') if row['valueParam'] else []:
            index,value=map(int,token.split('#'))
            if index in indices or not 1<=index<=len(params) or not -(2**31)<=value<2**31:
                raise ValueError('invalid-override-parameter')
            indices.add(index);params[index-1]=value
        fields['functionParams']=list(params)
        if row['overrideDuration']!=0:
            if obj['source']['type']=='ConfigTSpElementParams':raise ValueError('sp-duration-override')
            if healing:raise ValueError('heal-duration-override')
            if team_shield:raise ValueError('team-shield-duration-override')
            fields['time']=row['overrideDuration']
    return result


def compile_persistent_properties(objects, source_exit_reference=False, build='2160028'):
    effects=[]
    for obj in objects:
        if obj['source']['type']!='ConfigTChangePropertyElementParams':return []
        f=obj['data']['fields'];p=f['formulaParams']['fields']
        clear=f['clearType']['rawValue']
        supported_attributes=(21,*range(51,61),*((7,8,23,29,105,222,229,231) if source_exit_reference or build=='3217420' else ()))
        calculation=f['calculateType']['rawValue']
        native_percent=build=='3217420' and calculation==2 and f['attributeID']['rawValue']==229 and p['function_2']==3
        if (f['time']!=-1 or clear not in ((0,74) if source_exit_reference else (0,)) or f['combineType']['rawValue']!=3 or
            f['defaultConditions'] or f['changePeopertyConditionArrayDatas'] or f['changeType']['rawValue']!=0 or
            f['specialPropertyType']['rawValue']!=0 or f['attributeID']['rawValue'] not in supported_attributes or
            clear==74 and (f['executeTargetType']['rawValue']!=0 or f['inheritType']['rawValue']!=0) or
            (not native_percent and (calculation!=1 or p['function_2']!=5)) or p['function_1']!=1 or
            p['formulaParamValues'][6]!=10000):return []
        effects.append({'source':obj['source'],'elementId':f['elementConfigId'],'targetType':0,
            'durationMs':None,'clearType':clear,'stackMode':'replace','maxStacks':1,'clearOnOwnerDeath':bool(clear&2),
            **({'sourceClearPolicy':'source-owner-clear-flags-reference'} if clear else {}),
            'modifiers':[{'kind':'battle-property','attributeId':f['attributeID']['rawValue'],'bucket':'dynamicPercent' if native_percent else 'dynamicExtra',
                          'valueRaw':p['formulaParamValues'][0],'propertyTags':f['defaultPropertyTags'],'scaleWithStacks':False}]})
    return effects


def compile_actor_hp_reaction(objects, programs):
    # Current three-node, self-targeted low-HP shield reaction. Shield
    # function_1/function_2 are capacity/lifetime, not property probability.
    if len(objects)!=3:return None
    by_type={o['source']['type']:o for o in objects}
    if set(by_type)!={'ConfigTTriggerElementParams','ConfigTShieldElementParams','ConfigTBuffElementParams'}:return None
    trigger=by_type['ConfigTTriggerElementParams'];shield=by_type['ConfigTShieldElementParams'];buff=by_type['ConfigTBuffElementParams']
    f=trigger['data']['fields'];s=shield['data']['fields'];b=buff['data']['fields']
    if (f['triggerType']['rawValue']!=1 or f['triggerParam1']!=4 or f['triggerCounter']!=-1 or f['duration']!=-1 or
        f['triggerConditionType']['rawValue']!=0 or f['triggerTargetType']['rawValue']!=0 or f['clearType']['rawValue']!=0 or
        f['triggerIntervalTimes'] not in (0,1) or f['zeroEffectList'] or f['finishEffectList'] or f['triggerInv']<0):return None
    conditions=[c['fields'] for c in f['triggerConditionList']]
    if [c['conditionParam2'] for c in conditions]!=[211,1013] or any(c['conditionParam1']!=10000 or c['conditionParamList'] or c['conditionParam3'] or c['conditionParam4'] for c in conditions):return None
    effects=[e['fields'] for e in f['triggerEffectList']]
    expected=[shield,buff]
    if len(effects)!=2 or any(e['effectType']['rawValue']!=0 or e['targetType']['rawValue']!=0 or
        (e['targetElementUID']['assetPath'],e['targetElementUID']['localId'])!=(o['source']['assetPath'],o['source']['localId']) for e,o in zip(effects,expected)):return None
    sf=s['formulaParams']['fields'];bf=b['formulaParams']['fields']
    if (s['calculateType']['rawValue']!=0 or s['combineType']['rawValue']!=3 or s['combineMaxShieldFuncId']!=0 or s['clearType']['rawValue']!=0 or
        s['teamShield'] or s['snapshot'] or s['maxCount']!=0 or s['interruptionLevel']!=0 or s['exitBattleClear'] or
        sf['function_1']!=108 or sf['function_2']!=12 or sf['formulaParamValues'][1]!=-1 or s['shieldParams']!=[9,10] or
        b['combineType']['rawValue']!=3 or b['clearType']['rawValue']!=0 or b['frequency']!=0 or b['time']<=0 or b['pauseWhenExecutorLeave'] or b['inherit'] or
        bf['function_1']!=1 or bf['function_2']!=0):return None
    if not all(i in programs for i in (211,1013,108,12)):return None
    return {'source':trigger['source'],'cooldownMs':f['triggerInv'],'initialLastTriggerSeconds':-1111,
        'conditions':[programs[211],programs[1013]],'conditionParameters':f['formulaParams']['fields']['formulaParamValues'],
        'shield':{'source':shield['source'],'elementId':s['elementConfigId'],'capacityFormula':programs[108],
            'durationFormula':programs[12],'parameters':sf['formulaParamValues'],'damageTypes':[9],'elementTypes':[10]},
        'marker':{'source':buff['source'],'elementId':b['elementConfigId'],'durationMs':b['time']}}


def collect_grade_profiles(root):
    """Bind every entry level separately; never reuse a level-1 set profile."""
    load=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
    cultivation=load(root/'native-cultivation.json')
    if str(load(root/'current-formula-native/report.json')['build'])!='2160028':raise ValueError('formula build mismatch')
    formula_programs={r['id']:{**r,'build':'2160028'} for r in load(root/'current-formula-native/objects.json')[0]['data']['array']}
    controls={r['skillId']:r for r in load(root/'source-contracts-2160028-v5/controls.json')}
    overrides=load(root/'tables-2160028-native-language/Assets/ResourcesAssets/Config/NewTable/skillsub_ele_value.json')
    if str(cultivation['build'])!='2160028' or str(overrides['source']['build'])!='2160028':
        raise ValueError('grade source build mismatch')
    nodes={}
    with gzip.open(root/'native-effects-2160028-v6/effects.jsonl.gz','rt',encoding='utf-8') as stream:
        for line in stream:
            node=json.loads(line);nodes[node['source']['assetPath']+'|'+node['source']['localId']]=node
    roots={r['sourceKey'] for control in controls.values() for r in control['rootOccurrences']}
    behaviors={}
    with gzip.open(root/'source-contracts-2160028-v5/objects.jsonl.gz','rt',encoding='utf-8') as stream:
        for line in stream:
            node=json.loads(line)
            if node['key'] in roots:behaviors[node['key']]=node
    profiles=[]
    for entry in cultivation['tables']['skill_entry']:
        if not entry['skillId'] and not entry['subSkillId']:continue
        skill=entry['skillId'];level=entry['skillLv']
        levels=[r for r in cultivation['tables']['skill_level'] if r['skillId']==skill and r['level']==level]
        control=controls.get(levels[0]['subSkillId']) if len(levels)==1 else None
        bound=[r for r in overrides['rows'] if r['skillId']==skill and r['level']==level]
        group={'setId':None,'skillId':skill,'objects':[nodes[k] for k in control['objectKeys'] if k in nodes] if control else []}
        override_issue=None
        try:group['objects']=apply_grade_overrides(group['objects'],bound)
        except ValueError as error:override_issue=str(error)
        result=compile_effects({'build':'2160028','sets':[group],'formulaPrograms':formula_programs})['sets'][0]
        reaction=compile_actor_hp_reaction(group['objects'],formula_programs)
        if reaction:result.update(rules=[],issues=[],supported=True,actorHpReaction=reaction)
        for rule in result['rules']:
            for condition in rule['conditions']:
                if condition['conditionParam1']==13:
                    condition['elementSources']=[o['source'] for o in nodes.values() if o['data']['fields'].get('elementConfigId')==condition['conditionParam2']]
                    if not condition['elementSources']:
                        result['issues'].append({'reason':'event-element-source-missing'});result['supported']=False
        persistent=compile_persistent_properties(group['objects'])
        if persistent:
            result['initialEffects']=persistent
            result['supported']=True
        result.pop('setId')
        result.update(skillEntryId=entry['skillEntryId'],entryRowId=entry['Id'],level=level,
                      subSkillId=levels[0]['subSkillId'] if len(levels)==1 else None,overrides=bound)
        injected_sources=[]
        for occurrence in control['rootOccurrences'] if control else []:
            behavior=behaviors.get(occurrence['sourceKey'],{}).get('data',{}).get('fields',{})
            injected_sources.extend(ref for ref in behavior.get('elementDataList',[]) if not ref.get('null'))
        result['sourceBranches']=describe_branches(group['objects'],formula_programs,injected_sources)
        reasons=[]
        nested=any(r.get('temporaryListener') for r in result['rules'])
        if nested and (len(injected_sources)!=1 or
            (injected_sources[0]['assetPath'],injected_sources[0]['localId'])!=
            (result['rules'][0]['source']['assetPath'],result['rules'][0]['source']['localId'])):
            reasons.append('nested-listener-root-injection')
        if entry['skillType']!=1:reasons.append('special-entry-runtime-binding')
        if entry['subSkillId']:reasons.append('entry-direct-subskill-binding')
        if not control or control['missingReferences']:reasons.append('skill-level-control-binding')
        if override_issue:reasons.append(override_issue)
        if control and any(r['type']!='ConfigInjectToOwnElementBehaviorData' or r['startFrame']!=0 for r in control['rootOccurrences']):
            reasons.append('root-dispatch-binding')
        if control:
            for occurrence in control['rootOccurrences']:
                behavior=behaviors.get(occurrence['sourceKey'],{}).get('data',{}).get('fields',{})
                if (behavior.get('directInjectTargetType',{}).get('rawValue')!=0 or
                    behavior.get('removeElementOnEnd') is not False or behavior.get('elementList') or
                    not behavior.get('elementDataList')):
                    reasons.append('root-injection-target-or-lifecycle');break
            if not control['rootOccurrences']:reasons.append('missing-root-dispatch')
            result['controlSource']=control['source']
        if not result['rules'] and not persistent and not reaction:reasons.append('non-event-effect-lifecycle')
        result['issues'].extend({'reason':r} for r in reasons)
        result['supported']=result['supported'] and not reasons
        if result['supported']:
            for branch in result['sourceBranches']:
                branch['requiredNativeInputs']=[]
                if reaction:
                    branch['requiredNativeInputs'].extend(['actor-hp-after-settlement','native-after-receive-emission','external-element-layers','resolved-shield-properties'])
                if nested:branch['requiredNativeInputs'].extend(['native-listener-instance','enemy-registration-snapshot','native-weak-break-receipt'])
                if branch['triggerKind']=='timer':branch['requiredNativeInputs'].extend(['native-timer-attempt-stream','native-element-elapsed-clock'])
                if branch['triggerKind']=='event' and branch['eventCounter']>=0:
                    branch['requiredNativeInputs'].append('native-trigger-reset-on-counter-completion')
                branch['pendingCapabilities']=[x for x in branch['pendingCapabilities'] if x not in (
                    'native-timer-attempt-lifecycle','finite-event-counter-and-finish-lifecycle','native-formula-condition-entity-binding',
                    *(['nested-trigger-instance-lifecycle','native-registration-target-binding','temporary-trigger-expiry-and-unregister'] if nested else []),
                    *(['actor-shield-grant-and-settlement'] if reaction else []))]
        profiles.append(result)
    return profiles


def bind_live_loadout(repo, output):
    """Rebind the admitted slot recipes only after comparing their live source closure."""
    load=lambda path:json.loads(path.read_text(encoding='utf-8-sig'))
    data=repo/'src/data'
    beta=load(data/'cn3217420LoadoutEffects.json')
    live=load(output)
    old_graph=load(repo/'work/cn-open-beta-3217420/loadout-source-r1/loadout-native-sources-3217420.json')
    new_graph=load(data/'cn35102511LoadoutNativeSources.json')
    assert beta['build']==old_graph['build']=='3217420' and live['build']==new_graph['build']=='35102511'
    assert live['sourceSnapshotId']==new_graph['sourceSnapshotId']=='cn-pc-35102511-planning'
    location_fields={'sourcePointer','pointer','assetPathId','typeId','declaredTypeId','vStringId','subTypeId','build'}
    def semantic(value):
        if isinstance(value,list):return [semantic(item) for item in value]
        if isinstance(value,dict):return {key:semantic(item) for key,item in value.items() if key not in location_fields}
        return value

    def native_key(ref):return f"{ref['assetPath']}|{ref['localId']}"
    def sources(graph):
        return {native_key(node['source']):node for section in ('records','ownerDefinitions','targetDefinitions')
            for node in graph[section]}
    old_sources,new_sources=sources(old_graph),sources(new_graph)
    old_controls,new_controls=({row['controlId']:row for row in graph['controls']} for graph in (old_graph,new_graph))
    old_formulas,new_formulas=({row['id']:row for row in graph['formulaPrograms']} for graph in (old_graph,new_graph))
    def level_overrides(build):
        rows={}
        for row in load(data/f'cn{build}LoadoutCatalog.json')['tables']['skillsub_ele_value']:
            rows.setdefault((row['skillId'],row['level']),[]).append(row)
        return rows
    old_overrides,new_overrides=map(level_overrides,('3217420','35102511'))
    def prove_node(key):
        if key not in old_sources or key not in new_sources or semantic(old_sources[key]['data'])!=semantic(new_sources[key]['data']):
            raise ValueError(f'原生配装对象在新版改变或缺失：{key}')
        return new_sources[key]['source']

    def bind(value):
        if isinstance(value,list):return [bind(item) for item in value]
        if not isinstance(value,dict):return value
        if isinstance(value.get('formula'),list) and 'id' in value and 'usedEntityProperty' in value:
            formula_id=value['id']
            if semantic(old_formulas.get(formula_id))!=semantic(new_formulas.get(formula_id)) or formula_id not in new_formulas:
                raise ValueError(f'原生配装公式在新版改变或缺失：{formula_id}')
            return new_formulas[formula_id]
        result={key:bind(item) for key,item in value.items()}
        if 'assetPath' in value and 'localId' in value:
            source=prove_node(native_key(value))
            result.update({key:source[key] for key in value.keys()&source.keys()&location_fields})
        return result

    rebound_definitions={native_key(row['source']):row for row in live['nativeElementDefinitions']}
    for row in beta['nativeElementDefinitions']:
        key=native_key(row['source'])
        prove_node(key)
        rebound_definitions[key]=new_sources[key]
    live['nativeElementDefinitions']=list(rebound_definitions.values())

    def identity(row):
        return (row['skillId'],row['level'],row.get('entryRowId'),row['subSkillId'],row.get('setId'))
    rebound=0
    for section in ('sets','gradeSkills'):
        recipes={identity(row):row for row in beta[section] if row['supported']}
        if set(recipes)-{identity(row) for row in live[section]}:
            raise ValueError('新版配装来源缺少公测已接入的档位')
        for index,current in enumerate(live[section]):
            previous=recipes.get(identity(current))
            if not previous:continue
            old_control=old_controls[previous['subSkillId']]
            new_control=new_controls[current['subSkillId']]
            if old_control['objectKeys']!=new_control['objectKeys'] or old_control['missing'] or new_control['missing']:
                raise ValueError(f'新版原生配装控制引用改变：{identity(current)}')
            for key in new_control['objectKeys']:prove_node(key)
            grade=current['skillId'],current['level']
            former={row['id']:row for row in old_overrides.get(grade,[])}
            recent={row['id']:row for row in new_overrides.get(grade,[])}
            recipe_rows=previous.get('overrides',[])
            if former!=recent or any(recent.get(row['id'])!=row for row in recipe_rows):
                raise ValueError(f'新版配装档位参数改变：{identity(current)}')
            profile=bind(previous)
            live[section][index]={**profile,'controlSource':current['controlSource'],'overrides':recipe_rows,
                'bindingEvidence':{'sourceSnapshotId':live['sourceSnapshotId'],'policy':'same-native-control-closure-and-level-parameters',
                    'controlId':current['subSkillId'],'objects':len(new_control['objectKeys'])}}
            rebound+=1
    path=output.with_name(output.name+'.tmp')
    path.write_text(json.dumps(live,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    path.replace(output)
    print({'rebound':rebound,'supportedGrades':sum(row['supported'] for row in live['gradeSkills']),
           'supportedSets':sum(row['supported'] for row in live['sets'])})


if __name__=='__main__':
    import sys
    if len(sys.argv)==3 and sys.argv[1]=='--bind-live-loadout':
        bind_live_loadout(Path(__file__).resolve().parents[1],Path(sys.argv[2]))
        sys.exit(0)
    p=argparse.ArgumentParser();p.add_argument('--source',type=Path);p.add_argument('--root',type=Path,default=Path('work/cb3-cn-0306'));p.add_argument('--out',type=Path,required=True);p.add_argument('--source-exit-reference',action='store_true');a=p.parse_args()
    source=json.loads(a.source.read_text(encoding='utf-8')) if a.source else collect_graphs(a.root)
    result=compile_effects(source,source_exit_reference=a.source_exit_reference)
    if not a.source:
        profiles=collect_grade_profiles(a.root)
        (a.root/'equipment-grade-profile-audit.json').write_text(json.dumps(
            {'build':'2160028','profiles':profiles},ensure_ascii=False,indent=2),encoding='utf-8')
        result['gradeSkills']=[{k:v for k,v in r.items() if k!='sourceBranches'} for r in profiles if r['supported']]
        result['gradeProfileCoverage']={'total':len(profiles),'supported':len(result['gradeSkills'])}
    a.out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print({'supportedSets':[s['setId'] for s in result['sets'] if s['supported']],
           'pendingSets':[s['setId'] for s in result['sets'] if not s['supported']]})
