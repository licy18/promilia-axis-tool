"""Record the current inherited-element cleanup source without changing runtime state."""
import json,re
from pathlib import Path

root=Path(__file__).resolve().parents[2]
inspection=root/'work/cb3-cn-2451868/hotfix-assemblies/inspection'
enum=(inspection/'EElementInheritType.cs').read_text(encoding='utf-8-sig')
block=re.search(r'enum EElementInheritType\s*\{([^}]+)\}',enum).group(1)
names=[s.strip() for s in re.sub(r'\[[^\]]*\]','',block).split(',') if s.strip()]
if names!=['None','Self','Source']:
    raise ValueError('Current inheritance enum needs fresh interpretation')
if 'BeforeHeroSwitchStay = 15' not in (inspection/'EElementTriggerEventType.cs').read_text(encoding='utf-8-sig'):
    raise ValueError('Current switch event enum changed')
source=json.loads((root/'src/data/cnPlanningSupportedFreeInput.json').read_text(encoding='utf-8-sig'))
objects=source['cnCombatContract']['actionLayerBindings']['objects']
writers=json.loads((root/'work/visual-continuation/element-inherit-writes-245-20261017.json').read_text(encoding='utf-8-sig'))
if writers['target']!='Lens.Gameplay.Modules.BigWorld.BaseElement::set_inheritType' or writers['dataBuild']!='2451868':
    raise ValueError('Current exact setter references missing')
definitions=[]
for obj in objects:
    fields=obj['data']['fields']
    if 'inheritType' in fields:
        definitions.append({'source':obj['source'],'elementId':fields.get('elementConfigId'),
            'inheritType':fields['inheritType']['rawValue'],'inheritBoolean':fields.get('inherit')})
report={'kind':'cn-switch-inheritance-source-audit','dataBuild':'2451868','defaultPackageBuild':'2302423',
    'sourceSnapshotId':'cn-pc-2451868-planning','enumValues':{'None':0,'Self':1,'Source':2},
    'cleanupPredicate':'BaseElement.inheritType != EElementInheritType.None',
    'cleanupOperation':'FreeElement(tempId), remove from existElements; does not destroy the hero',
    'beforeSwitchStayEvent':15,'objectClosureCount':len(objects),'typedDefinitions':definitions,
    'nonNoneDefinitions':[d for d in definitions if d['inheritType']!=0],
    'beforeSwitchStayTriggers':[o['source'] for o in objects if o['data']['fields'].get('triggerType',{}).get('rawValue')==15],
    'exactManagedSetterCallers':[r['owners'] for r in writers['records']],
    'codeEvidence':[str((inspection/name).relative_to(root)) for name in
        ['HeroEntity.cs','BaseElement.cs','BuffElement.cs','StackElement.cs','EElementInheritType.cs','EElementTriggerEventType.cs']],
    'scope':'当前已解析976对象闭包及主程序集准确setter引用；范围外队友、Lua和服务器初始继承效果仍须另行核对。inherit布尔值不能当作inheritType。',
    'runtimeCleanupImplemented':False,'wholeCharacterAccepted':False}
out=root/'work/visual-continuation/switch-inheritance-source-245-20261017.json'
out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'output':str(out),'objects':len(objects),'typed':len(definitions),
    'nonNone':len(report['nonNoneDefinitions']),'switchTriggers':len(report['beforeSwitchStayTriggers'])}))
