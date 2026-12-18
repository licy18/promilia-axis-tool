"""Verify the live lifecycle contract against decoded managed method bodies."""
import argparse
from collections import defaultdict
from bisect import bisect_right
from pathlib import Path
import struct
import sys

from prepare import BUILD, HERE, OLD, REPO, sha
from client.semantic import read_json, write_json

sys.path.insert(0,str(REPO/'work/tools/managed-il'))
import pefile
from dncil.cil.body.reader import read_method_body_from_bytes

METHODS={
    'SubSkillPlayer': {'SetupFrameCount','ProcessFixedUpdateFrame','HandleFrameUpdateFailure','Stop'},
    'InputIgnoreBehavior': {'Start','Update','End','SetIgnore'},
    'IndependentEntity': {'OnUpdate','OnRemove'},
    'HeroSwitchComponent': {'Ctor','OnUpdate'},
    'WaitActiveSkillEnd': {'OnExecute','OnUpdate'},
    'CoolDown': {'OnUpdate','SetSkillCoolDown','GetSkillCoolDown'},
}


def scan(directory):
    metadata=read_json(directory/'assembly-csharp.metadata-report.json')
    dll=directory/'inspection/Assembly-CSharp.dll'
    source=(directory/'assembly-csharp.metadata-decoded.cdph.bin').read_bytes()
    streams=metadata['streams']
    meta=streams['#~']['offset']
    flags=source[meta+6]
    table_ids=[i for i in range(64) if struct.unpack_from('<Q',source,meta+8)[0] & (1<<i)]
    counts=dict(zip(table_ids,struct.unpack_from(f'<{len(table_ids)}I',source,meta+24)))
    s,g,b=[4 if flags & flag else 2 for flag in (1,2,4)]
    def table_size(i):return 4 if counts.get(i,0)>=65536 else 2
    def coded(bits,*kinds):return 4 if max(counts.get(i,0) for i in kinds)>=(1<<(16-bits)) else 2
    typedefref=coded(2,2,1,27)
    members=coded(3,2,1,26,6,27)
    rowspec={0:[2,s,g,g,g],1:[coded(2,0,26,35,1),s,s],2:[4,s,s,typedefref,table_size(4),table_size(6)],
        3:[table_size(4)],4:[2,s,b],5:[table_size(6)],6:[4,2,2,s,b,table_size(8)],7:[table_size(8)],
        8:[2,2,s],9:[table_size(2),typedefref],10:[members,s,b]}
    table_offsets={}
    cursor=meta+24+len(table_ids)*4
    for kind in range(11):
        table_offsets[kind]=cursor
        cursor+=counts.get(kind,0)*sum(rowspec[kind])
    def row(kind,index):
        spec=rowspec[kind]
        start=table_offsets[kind]+(index-1)*sum(spec)
        return struct.unpack_from('<'+''.join('I' if n==4 else 'H' for n in spec),source,start)
    def name(index):
        start=streams['#Strings']['offset']+index
        return source[start:source.index(0,start)].decode('utf8',errors='replace')
    if len(metadata['types'])!=counts[2] or len(metadata['methods'])!=counts[6] or metadata['typeRowSize']!=sum(rowspec[2]):
        raise ValueError('Decoded metadata disagrees with the managed table receipt')
    types=[row(2,i) for i in range(1,counts[2]+1)]
    methods=[item[-1] for item in types]
    fields=[item[-2] for item in types]
    def qualified(kind,index):
        if kind==2:
            value=metadata['types'][index-1]
            return f"{value['namespace']}.{value['name']}"
        if kind==1:
            record=row(kind,index)
            return f'{name(record[2])}.{name(record[1])}'
        if kind==6:return qualified(2,bisect_right(methods,index))
        return f'type-kind-{kind}'
    def operand(value,offsets):
        if hasattr(value,'table'):
            kind,index=value.table,value.rid
            if kind in (1,2):return (kind,qualified(kind,index))
            if kind==4:
                _,member,_=row(kind,index)
                return (kind,qualified(2,bisect_right(fields,index)),name(member))
            if kind==6:
                _,_,_,member,_,_=row(kind,index)
                return (kind,qualified(kind,index),name(member))
            if kind==10:
                parent,member,_=row(kind,index)
                parent_kind=(2,1,26,6,27)[parent&7]
                return (kind,qualified(parent_kind,parent>>3),name(member))
            return ('token-kind',kind)
        if isinstance(value,list):return tuple(offsets.get(i,i) for i in value)
        if not isinstance(value,(str,int,float,type(None))):return str(value)
        return value
    pe=pefile.PE(str(dll),fast_load=True)
    result=defaultdict(list)
    for i,owner in enumerate(metadata['types']):
        wanted=METHODS.get(owner['name'])
        if not wanted:continue
        current=methods[i]-1
        end=methods[i+1]-1 if i+1<len(types) else len(metadata['methods'])
        for method in metadata['methods'][current:end]:
            if method['name'] not in wanted or not method['rva']:continue
            code=read_method_body_from_bytes(pe.get_data(method['rva'],65536)).instructions
            offsets={ins.offset:i for i,ins in enumerate(code)}
            normalized=[]
            for ins in code:
                arg=operand(ins.operand,offsets)
                if ins.mnemonic.startswith(('br','beq','bge','bgt','ble','blt','bne','leave')) and isinstance(arg,int):
                    arg=offsets[arg]
                normalized.append((ins.mnemonic,arg))
            result[f'{owner["name"]}.{method["name"]}'].append(normalized)
    return {'inspectionSha256':sha(dll.read_bytes()),'methods':result}


def generate(research):
    old=scan(OLD/'managed-code')
    new=scan(research/'managed')
    compared={key:{'equivalent':value==old['methods'].get(key),
        'instructionCounts':[len(method) for method in value],
        'normalizedSha256':sha(repr(value).encode('utf8'))} for key,value in new['methods'].items()}
    write_json(HERE/'lifecycle-evidence.json',{'dataBuild':BUILD,
        'comparison':'opcode, branch destinations, constants and symbolic member names; metadata token slots are build-local',
        'olderInspectionSha256':old['inspectionSha256'],
        'inspectionSha256':new['inspectionSha256'],'methods':compared})
    for key,row in compared.items():print(key,row['equivalent'],row['instructionCounts'])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('research',type=Path)
    generate(parser.parse_args().research.resolve())
