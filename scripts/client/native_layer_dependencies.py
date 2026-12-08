"""Follow native formula element-layer operands rather than arbitrary numbers."""
import copy
import re


def collect_special_runtime_catalog(game_rows,dump_text=None,*,stack_element_ids=None):
    """Bind dynamic GetElement IDs to the source game table and native enum."""
    records=[row for row in game_rows if row.get('title')=='RESONANCE_ELEMENT_ID']
    if len(records)!=1:
        raise ValueError('当前调谐表缺失/不唯一')
    tokens=str(records[0].get('value','')).split('|')
    if not tokens or any(not token.isdigit() or int(token)<=0 for token in tokens):
        raise ValueError('当前调谐元素表不是正整数列表')
    record_ids=list(map(int,tokens))
    if stack_element_ids is None:
        enum=re.search(r'public enum (?:Macro\.)?EStackElementType[^\{]*\{([^}]+)\}',dump_text or '',re.S)
        stack_ids=[int(value) for value in re.findall(r'public const (?:Macro\.)?EStackElementType \w+ = (-?\d+);',enum.group(1))] if enum else []
    else:
        stack_ids=list(stack_element_ids)
    if not stack_ids or any(type(value) is not int or value<=0 for value in stack_ids) or len(set(stack_ids))!=len(stack_ids):
        raise ValueError('当前原生Stack枚举值缺失/不受支持')
    # SpecialElement.RandomOneReslut also resolves literal 407 before either
    # branch. Its current caller must provide an actual default-path object.
    return {8:{'elementIds':record_ids,'source':'game.RESONANCE_ELEMENT_ID'},
        9:{'elementIds':sorted(stack_ids)+[407],'source':'Macro.EStackElementType;SpecialElement.RandomOneReslut(407)'}}

def collect_layer_queries(programs, objects, formulas):
    index={}
    for formula in formulas:
        program=formula.get('nativeProgram') or formula
        index.setdefault(program['id'],[]).append(program)
    queries=[]
    def inspect(ids,parameters,source):
        for formula_id in ids:
            matches=index.get(formula_id,[])
            if len(matches)!=1 or not isinstance(matches[0].get('formula'),list):
                queries.append({'source':source,'formulaId':formula_id,'parameterIndex':None,'elementId':None,
                    'validElementId':False,'reason':'native-formula-missing-or-not-decoded'});continue
            for operand in matches[0].get('formula',[]):
                offset=operand.get('customInt',0)
                if operand.get('elementType')!=1 or operand.get('typeInt')!=-1 or not isinstance(offset,int) or offset>=0:
                    continue
                parameter=-offset
                value=parameters[parameter] if parameter<len(parameters) else None
                queries.append({'source':source,'formulaId':formula_id,'parameterIndex':parameter,
                    'targetType':operand.get('targetType'),'elementId':value,
                    'validElementId':type(value) is int and value>0})
    def walk(value,source):
        if isinstance(value,list):
            for child in value:walk(child,source)
        elif isinstance(value,dict):
            if isinstance(value.get('formulaParamValues'),list):
                inspect([v for key,v in value.items() if key.startswith('function_') and type(v) is int and v>0],value['formulaParamValues'],source)
            for child in value.values():walk(child,source)
    for program in programs:
        for instruction in program['instructions']:
            if instruction['behaviorType']=='ConfigTrackGroupSelectBehaviorData':
                fields=instruction['fields']
                inspect([condition['x'] for condition in fields['conditions']],fields['functionParam'],
                    f'control:{program["controlId"]}/form:{program["formIndex"]}/ordinal:{instruction["ordinal"]}')
    for node in objects:
        walk(node['data'],node['key'])
        fields=node['data']['fields']
        if node['source']['type']=='ConfigTBuffElementParams':
            for ordinal,condition in enumerate(fields.get('conditionElements',[])):
                # Buff conditions use the parent function parameter array and put the formula ID in Y.
                ids=[row['y'] for row in condition['fields'].get('ConditionList',[]) if type(row.get('y')) is int and row['y']>0]
                inspect(ids,fields.get('functionParams',[]),f'{node["key"]}:conditionElements:{ordinal}')
        # TriggerCheckTargetElementIdChecker reads the numeric condition ID,
        # which is not a UObject reference or a formula operand. Retain that
        # target definition even when no current action applies the marker.
        if node['source']['type']=='ConfigTTriggerElementParams':
            for phase in ('triggerConditionList','zeroTriggerConditionList','finishTriggerConditionList'):
                for ordinal,condition in enumerate(node['data']['fields'].get(phase,[])):
                    field=condition['fields']
                    if field.get('conditionParam1')!=10:continue
                    value=field.get('conditionParam2')
                    queries.append({'source':f'{node["key"]}:{phase}:{ordinal}','formulaId':None,'parameterIndex':None,
                        'targetType':2,'elementId':value,'validElementId':type(value) is int and value>0,
                        'queryKind':'trigger-target-element-id'})
    return queries

def collect_layer_dependency_closure(programs,objects,formulas,elements,by_key,supplement=None,runtime_catalog=None):
    selected={node['key']:node for node in objects}
    pending=collect_layer_queries(programs,objects,formulas)
    processed=set();edges=[];issues=[];added=[];runtime_edges=[];runtime_seen=set()
    def include(node):
        key=node.get('key') or f'{node["source"]["assetPath"]}|{node["source"]["localId"]}'
        if key in selected:return
        node=copy.deepcopy(node);node['key']=key
        if supplement:supplement(node)
        selected[key]=node;added.append(key)
        pending.extend(collect_layer_queries([], [node], formulas))
        walk_references(node['data'])
        walk_runtime(node)
    def walk_references(value):
        if isinstance(value,list):
            for child in value:walk_references(child)
        elif isinstance(value,dict):
            if value.get('assetPath') and value.get('localId') is not None and not value.get('null'):
                child_key=f'{value["assetPath"]}|{value["localId"]}'
                if child_key in by_key:include(by_key[child_key])
            for child in value.values():walk_references(child)
    def walk_runtime(node):
        fields=node.get('data',{}).get('fields',{})
        kind=fields.get('specialElementType',{}).get('rawValue')
        if node['source']['type']!='ConfigTSpecialElementParams' or kind not in (8,9) or node['key'] in runtime_seen:return
        runtime_seen.add(node['key'])
        catalog=(runtime_catalog or {}).get(kind)
        if not catalog:
            issues.append({'source':node['key'],'reason':'native-special-runtime-catalog-missing','specialType':kind});return
        for element_id in catalog['elementIds']:
            key=f'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_{element_id}.asset|0'
            target=by_key.get(key)
            if not target or target.get('data',{}).get('fields',{}).get('elementConfigId')!=element_id:
                issues.append({'source':node['key'],'reason':'native-special-runtime-default-source-missing','elementId':element_id});continue
            runtime_edges.append({'source':node['key'],'specialType':kind,'elementId':element_id,'sourceKey':key,'catalogSource':catalog['source']})
            include(target)
    # Initial roots can themselves carry area/Buff/trigger UID children.
    # Previously only nodes reached through a formula operand were walked.
    for node in objects:
        walk_references(node['data']);walk_runtime(node)
    while pending:
        query=pending.pop(0)
        identity=(query['source'],query['formulaId'],query['parameterIndex'],query['elementId'])
        if identity in processed:continue
        processed.add(identity)
        if not query['validElementId']:
            issues.append({**query,'reason':query.get('reason','native-layer-operand-has-no-positive-element-id')});continue
        candidates=elements.get(query['elementId'],[])
        keys={f'{node["source"]["assetPath"]}|{node["source"]["localId"]}':node for node in candidates}
        if not keys:
            issues.append({**query,'reason':'native-layer-source-missing','candidateKeys':[]});continue
        # GetElementTotalLayer observes live instances by numeric element ID.
        # Definitions sharing that ID are dependencies, not implicit instances.
        edges.append({**query,'sources':[{'sourceKey':key,'sourceType':node['source']['type']} for key,node in sorted(keys.items())]})
        for node in keys.values():include(node)
    return {'objects':list(selected.values()),'addedKeys':added,'queries':edges,'runtimeQueries':runtime_edges,'issues':issues}
