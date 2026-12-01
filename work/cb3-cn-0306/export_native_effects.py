"""Expand effect declarations from current AzurConfig; preserve every gap."""
import argparse,collections,gzip,json,re,sys
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parents[1]/'scripts'))
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields
from client.semantic import write_json
p=root/'decoded-2160028-v2'
g=AzurObjects(next(p.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(p.glob('*vstring_vstring*')).read_bytes()))
ap=argparse.ArgumentParser();ap.add_argument('--schema',type=Path,default=root/'object-schema-v5.json');ap.add_argument('--out',type=Path,default=root/'native-effects-2160028-v5');args=ap.parse_args()
schema=json.loads(args.schema.read_text())['types']
enums=re.findall(r'(?:public|private|internal) enum ([\w.]+)',(root/'code/dump/dump.cs').read_text(encoding='utf8'))
reader=NativeFields(g,schema,{'int':[0x33f0190,0x6a6c680],'bool':0x33efc60,'float':0x33f0510,'long':0x33f0260,'VString':[0x33f09b0,0x6a6c680],'array':0x6a6a690,'pointer':[0x33f0370,0x6a6c680],'MyFloat':0x6a6cef0},enums)
reader.readers.update(Vector3=0x6a6e7b0,MyCurveKeyframeSize=32)
reader.readers.update(UObjectId=0x33f0880)
out=args.out
if out.exists():raise ValueError('output exists')
out.mkdir();counts=collections.Counter();ids=collections.defaultdict(list);gaps=collections.Counter()
with gzip.open(out/'effects.jsonl.gz','wt',encoding='utf8') as stream:
    for item in g.by_key.values():
        if not item['type'].startswith('ConfigT') or 'ElementParam' not in item['type']:continue
        node=reader.object(item['pointer'],item['type']);counts[item['type']]+=1
        for issue in node['issues']:gaps[(item['type'],issue.get('field'),issue['code'])]+=1
        eid=node['fields'].get('elementConfigId')
        if isinstance(eid,int):ids[eid].append({'localId':str(item['localId']),'assetPathId':item['assetPathId'],'type':item['type'],'pointer':item['pointer']})
        stream.write(json.dumps({'source':g.identity(item),'data':node},ensure_ascii=False,allow_nan=False)+'\n')
write_json(out/'element-id-index.json',dict(ids))
write_json(out/'field-gaps.json',[{'type':k[0],'field':k[1],'reason':k[2],'count':v} for k,v in gaps.items()])
write_json(out/'report.json',{'build':'2160028','sourceReport':str(p/'report.json'),'objects':sum(counts.values()),'types':dict(counts),'elementIds':len(ids),'duplicateIdCount':sum(len(v)>1 for v in ids.values()),'rootFieldGaps':sum(gaps.values()),'runtimeReady':False})
print('effects',sum(counts.values()),'ids',len(ids),'duplicate IDs',sum(len(v)>1 for v in ids.values()))
