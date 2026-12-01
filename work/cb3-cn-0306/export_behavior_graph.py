"""Expand current timeline behavior references without claiming runtime semantics."""
import collections,gzip,json,re,sys
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parents[1]/'scripts'))
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.native_fields import NativeFields
from client.semantic import write_json
p=root/'decoded-2160028-v2'
g=AzurObjects(next(p.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(p.glob('*vstring_vstring*')).read_bytes()))
schema=json.loads((root/'object-schema-v5.json').read_text())['types']
dump=(root/'code/dump/dump.cs').read_text(encoding='utf8')
enums=re.findall(r'(?:public|private|internal) enum ([\w.]+)',dump)
readers={'int':0x33f0190,'bool':0x33efc60,'float':0x33f0510,'long':0x33f0260,'VString':0x33f09b0,'array':0x6a6a690,'pointer':0x33f0370}
reader=NativeFields(g,schema,readers,enums)
reader.readers.update(int=[0x33f0190,0x6a6c680],VString=[0x33f09b0,0x6a6c680],pointer=[0x33f0370,0x6a6c680],MyFloat=0x6a6cef0,Vector3=0x6a6e7b0,MyCurveKeyframeSize=32)
out=root/'behavior-graph-2160028-v5'
if out.exists():raise ValueError('output exists')
out.mkdir()
used=set();counts=collections.Counter();missing=[];nulls=occurrences=0
with gzip.open(out/'occurrences.jsonl.gz','wt',encoding='utf8') as stream:
    for file in (root/'native-controls-2160028-v2/controls').glob('*.json'):
        control=json.loads(file.read_text(encoding='utf8'))
        for track_index,track in enumerate(control['tracks']):
            for line_index,line in enumerate(track.get('data',{}).get('behaviorlineControl',[])):
                for ordinal,ref in enumerate(line.get('behaviorList',[])):
                    key=(int(ref['localId']),ref['assetPathId'])
                    if key==(0,0):nulls+=1;continue
                    obj=g.by_key.get(key)
                    if obj is None:missing.append({'control':file.name,'reference':ref});continue
                    used.add(key);occurrences+=1
                    stream.write(json.dumps({'control':file.name,'controlId':control['data']['skillId'],
                        'trackOccurrence':track_index,'lineOrdinal':line_index,'behaviorOrdinal':ordinal,
                        'trackPointer':track['data']['sourcePointer'],'linePointer':line['sourcePointer'],
                        'startFrame':line.get('startFrame'),'endFrame':line.get('endFrame'),'eventFrame':line.get('eventFrame'),
                        'objectKey':[str(key[0]),key[1]],'pointer':obj['pointer'],'type':obj['type']})+'\n')
issues=collections.Counter();nodes_with_issues=0
def collect(node):
    if isinstance(node,dict):
        for issue in node.get('issues',[]):issues[(node.get('sourceType'),issue.get('field'),issue['code'])]+=1
        for k,v in node.items():
            if k!='issues':collect(v)
    elif isinstance(node,list):
        for v in node:collect(v)
with gzip.open(out/'behaviors.jsonl.gz','wt',encoding='utf8') as stream:
    for key in sorted(used):
        obj=g.by_key[key];counts[obj['type']]+=1
        node=reader.object(obj['pointer'],obj['type']);collect(node)
        nodes_with_issues+=bool(node.get('issues'))
        stream.write(json.dumps({'source':g.identity(obj),'data':node},ensure_ascii=False,allow_nan=False)+'\n')
write_json(out/'field-gaps.json',[{'type':k[0],'field':k[1],'reason':k[2],'count':v} for k,v in issues.items()])
report={'build':'2160028','uniqueBehaviors':len(used),'behaviorOccurrences':occurrences,'nullReferences':nulls,
        'missingReferences':missing,'types':dict(counts),'rootNodesWithFieldGaps':nodes_with_issues,
        'fieldGapOccurrences':sum(issues.values()),'runtimeReady':False}
write_json(out/'report.json',report)
print({k:v for k,v in report.items() if k!='types'})
