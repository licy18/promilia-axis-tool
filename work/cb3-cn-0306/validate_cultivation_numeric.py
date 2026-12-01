"""Independent decimal check of shared runtime components against native tables."""
import json
from decimal import Decimal, ROUND_FLOOR
from pathlib import Path
root=Path(__file__).resolve().parent
tables=json.loads((root/'native-cultivation.json').read_text(encoding='utf8'))['tables']
results=json.loads((root/'cultivation-numeric-source-results.json').read_text(encoding='utf8'))['results']
def one(table,**keys):
    found=[r for r in tables[table] if all(r[k]==v for k,v in keys.items())]
    assert len(found)==1,(table,keys)
    return found[0]
def attrs(raw):
    return {int(k):Decimal(v) if v else None for k,v in (s.split('#') for s in raw.split('|'))} if raw else {}
def floor(v):return int(v.to_integral_value(rounding=ROUND_FLOOR))
attributes=0
for case in results:
    missing=[]
    if case['kind']=='native-actor-base':
        hero=one('hero',id=case['characterId']);unit=one('unit_property',id=hero['propertyId'])
        level=one('template_hero',id=case['level'])
        a=attrs(one('template_value',id=level['baseAttribute'])['baseAttribute'])
        b=attrs(one('template_value',id=unit['baseAttributeId'])['baseAttribute'])
        expected={}
        for k,v in a.items():
            if k not in b:continue
            if v is None or b[k] is None:missing.append(k);continue
            value=v*b[k]/(10000 if k in (1,3,5,201,229,230) else 1)
            expected[k]=floor(value if k==5 else value+Decimal('0.5'))
    else:
        soul=one('soulessence',id=case['soulId'])
        rank=max((r for r in tables['soulessence_rank'] if r['relatedId']==soul['id']),key=lambda r:r['rank'])
        a=attrs(one('soulessence_value',id=soul['attribute']*1000+rank['rankLevelLimit'])['baseAttribute'])
        for k,v in attrs(rank['rankUpAttributeAll']).items():a[k]=a.get(k,Decimal(0))+v
        expected={k:floor(v) for k,v in a.items()}
    actual={r['id']:r['value'] for r in case['component']['attributes']}
    assert actual==expected,(case['characterId'],case.get('soulId'),actual,expected)
    assert case['component']['unresolvedAttributeIds']==missing
    attributes+=len(actual)
report={'cases':len(results),'exactAttributeValues':attributes,'decimalComparison':'pass','combatRuntimeReady':False}
(root/'cultivation-numeric-validation.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print(report)
