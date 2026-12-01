"""Verify that newly decoded fields do not change earlier source values."""
import collections,gzip,json
from pathlib import Path
root=Path(__file__).resolve().parent
def compare(a,b):
    if isinstance(a,dict):
        for key,value in a.items():
            if key!='issues':
                assert key in b
                compare(value,b[key])
    elif isinstance(a,list):
        assert len(a)==len(b)
        for x,y in zip(a,b):compare(x,y)
    else:assert a==b
stats=collections.Counter()
with gzip.open(root/'native-effects-2160028/effects.jsonl.gz','rt',encoding='utf8') as before,gzip.open(root/'native-effects-2160028-v3/effects.jsonl.gz','rt',encoding='utf8') as after:
    for a,b in zip(before,after,strict=True):
        a,b=json.loads(a),json.loads(b)
        compare(a,b);stats['comparedObjects']+=1
        fields=b['data']['fields']
        stats['formulaParamsDecoded']+=isinstance(fields.get('formulaParams'),dict) and 'fields' in fields['formulaParams']
        stats['functionParameterArrays']+=isinstance(fields.get('functionParams'),list)
        stats['fixedPointAmpDecoded']+=isinstance(fields.get('amp'),dict) and '_serializedValue'in fields['amp']
report={**stats,'allPreviouslyDecodedValuesUnchanged':True,'runtimeReady':False}
(root/'complex-field-validation-v3.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print(report)
