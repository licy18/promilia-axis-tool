"""Check shared panel reduction with Decimal and equipment source rows."""
import json
from decimal import Decimal, ROUND_FLOOR
from pathlib import Path
root=Path(__file__).resolve().parent
catalog=json.loads((root/'native-cultivation.json').read_text(encoding='utf8'))['tables']
cases=json.loads((root/'cultivation-equipment-panel-results.json').read_text(encoding='utf8'))['results']
groups=0
for case in cases:
    assert case['status']=='panel-produced'
    item=next(r for r in catalog['accessory'] if r['id']==case['id'])
    expected={}
    for row in catalog['accessory_main']:
        if row['groupId'] in (item['mainAttr'],item['elementAttr']) and row['level']==case['level']:
            key=int(row['battleInfo']);expected[key]=expected.get(key,0)+row['value']
    component=next(c for c in case['components'] if c['kind']=='native-equipment-main')
    assert {r['id']:r['value'] for r in component['attributes']}==expected
    for detail in case['panel']['core'].values():
        value=(Decimal(str(detail['externalBase']))*(1+Decimal(str(detail['externalPercentRaw']))/10000)
               +Decimal(str(detail['externalExtra'])))
        display=int((value if detail['attributeId']==5 else value+Decimal('0.5')).to_integral_value(rounding=ROUND_FLOOR))
        assert display==detail['displayValue']
        assert abs(value-Decimal(str(detail['effectiveValue'])))<Decimal('0.00000001')
        groups+=1
report={'equipmentCases':len(cases),'groupValuesChecked':groups,'decimalComparison':'pass','combatRuntimeReady':False}
(root/'cultivation-panel-validation.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print(report)
