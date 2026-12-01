"""Export current control/player/track source records, without runtime defaults."""
import json,sys
from pathlib import Path
from functools import lru_cache
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parents[1]/'scripts'))
from client.azur_objects import AzurObjects
from client.mmap_tables import VStrings
from client.semantic import write_json

p=root/'decoded-2160028-v2'
g=AzurObjects(next(p.glob('*azurconfig_azurconfig*')).read_bytes(),VStrings(next(p.glob('*vstring_vstring*')).read_bytes()))
schema=json.loads((root/'object-schema.json').read_text())['types']
selected={'ConfigSkillControlData','ConfigSkillPlayerData','ConfigFrameCountData',
          'ConfigBehaviorlineTrackControlData','ConfigBehaviorlineControlData'}

@lru_cache(maxsize=100000)
def read_object(pointer,kind):
    if pointer==0:return None
    result={'sourcePointer':pointer,'sourceType':kind}
    for field,desc in schema[kind].items():
        t=desc['type']
        if 'offset' not in desc:
            result[field]={'unresolved':desc.get('unresolved')};continue
        at=pointer+desc['offset']
        if t=='int':result[field]=g.read(at,'<i')[0]
        elif t=='long':result[field]=str(g.read(at,'<q')[0])
        elif t=='bool':
            value=g.read(at,'<B')[0]
            if value not in (0,1):raise ValueError('invalid source bool')
            result[field]=bool(value)
        elif t=='VString':result[field]=g.strings.get(g.read(at,'<I')[0])
        elif t.startswith('ConfigArray<'):
            inner=t[12:-1];array_pointer=g.read(at,'<I')[0]
            if inner=='UObjectId':
                result[field]=[{'localId':str(l),'assetPathId':s,'assetPath':g.strings.get(s)} for l,s in g.array(array_pointer,'<qI')]
            elif inner in selected:
                result[field]=[read_object(v[0],inner) for v in g.array(array_pointer,'<I')]
            elif inner in ('int','VString'):
                result[field]=[g.strings.get(v[0]) if inner=='VString' else v[0] for v in g.array(array_pointer,'<i')]
            else:result[field]={'sourceArrayPointer':array_pointer,'type':inner,'unresolved':'nested-type-not-expanded'}
        elif desc['readerRva']==0x33f0190:
            result[field]={'enumType':t,'rawValue':g.read(at,'<i')[0]}
        else:result[field]={'type':t,'unresolved':'field-type-not-expanded','sourceAddress':at}
    return result

out=root/'native-controls-2160028-v2'
if out.exists():raise ValueError('output exists')
out.mkdir()
count=forms=tracks=lines=missing=nulls=0
summaries=[]
for item in g.by_key.values():
    if item['type']!='ConfigSkillControlConfig':continue
    data_pointer=g.read(item['pointer']+schema[item['type']]['skillControlData']['offset'],'<I')[0]
    data=read_object(data_pointer,'ConfigSkillControlData')
    if data is None:raise ValueError('missing control data')
    linked=[]
    for player in data['skillPlayers']:
        forms+=1
        for ref in player['skillTrackDatas']:
            if int(ref['localId'])==0 and ref['assetPathId']==0:
                nulls+=1;linked.append({'reference':ref,'status':'source-null-reference'});continue
            target=g.by_key.get((int(ref['localId']),ref['assetPathId']))
            if not target:
                missing+=1;linked.append({'reference':ref,'unresolved':'object-not-in-azurconfig'});continue
            if target['type'] not in selected:
                linked.append({'reference':ref,'target':g.identity(target),'unresolved':'track-type-not-expanded'});continue
            track=read_object(target['pointer'],target['type'])
            linked.append({'reference':ref,'target':g.identity(target),'data':track})
            tracks+=1;lines+=len(track.get('behaviorlineControl',[]))
    filename=f'{count:05d}-{data["skillId"]}.json'
    write_json(out/'controls'/filename,{'build':'2160028','source':g.identity(item),'data':data,'tracks':linked,'runtimeReady':False})
    summaries.append({'skillId':data['skillId'],'fps':data['framePerSecond'],'forms':len(data['skillPlayers']),'output':'controls/'+filename})
    count+=1
write_json(out/'report.json',{'sourceReport':str(p/'report.json'),'build':'2160028','directoryTypes':len(g.types),
    'uniqueObjects':len(g.by_key),'controls':count,'forms':forms,'linkedTracks':tracks,'lines':lines,
    'missingTracks':missing,'nullTrackReferences':nulls,'runtimeReady':False,'records':summaries})
write_json(out/'type-directory.json',[{k:v for k,v in t.items() if k!='entries'}|{'count':len(t['entries'])} for t in g.types])
print(count,forms,tracks,lines,missing)
