import gzip,json,collections
from pathlib import Path
root=Path(__file__).resolve().parent
def compare(a,b):
    if isinstance(a,dict):
        for k,v in a.items():
            if k!='issues':
                assert k in b
                compare(v,b[k])
    elif isinstance(a,list):
        assert len(a)==len(b)
        for x,y in zip(a,b):compare(x,y)
    else:assert a==b
report={'runtimeReady':False,'results':[]}
for old,new,file in [('native-effects-2160028-v3','native-effects-2160028-v5','effects.jsonl.gz'),('behavior-graph-2160028','behavior-graph-2160028-v5','behaviors.jsonl.gz')]:
    count=0
    with gzip.open(root/old/file,'rt',encoding='utf8') as a,gzip.open(root/new/file,'rt',encoding='utf8') as b:
        for before,after in zip(a,b,strict=True):
            compare(json.loads(before),json.loads(after));count+=1
    report['results'].append({'baseline':old,'current':new,'objects':count,'previousValuesUnchanged':True})
(root/'vector-validation.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print(report)
