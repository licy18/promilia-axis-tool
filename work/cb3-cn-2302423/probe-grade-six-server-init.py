"""Bounded current-binary probes with exact PE runtime-function ranges."""
import argparse,bisect,json,re,struct
from pathlib import Path
import capstone,pefile
root=Path(__file__).resolve().parents[2]
binary=Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')
pe=pefile.PE(str(binary),fast_load=True)
directory=pe.OPTIONAL_HEADER.DATA_DIRECTORY[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXCEPTION']]
entries=list(struct.iter_unpack('<III',pe.get_data(directory.VirtualAddress,directory.Size)))
starts={start:(start,end,unwind) for start,end,unwind in entries}
with (root/'work/cb3-cn-0306/code/dump/dump.cs').open(encoding='utf-8') as stream:
    method_starts=sorted({int(match[1],16) for line in stream if (match:=re.search(r'RVA: 0x([0-9a-fA-F]+)',line))})
base=pe.OPTIONAL_HEADER.ImageBase
decoder=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
parser=argparse.ArgumentParser()
parser.add_argument('--target',action='append',default=[])
parser.add_argument('--tag',default='r2-20261016')
args=parser.parse_args()
if not re.fullmatch(r'[a-z0-9-]+',args.tag):raise ValueError('invalid probe tag')
targets={'server-grade-request':0x44c0050,'server-grade-apply':0x593cf50,'server-base-sync':0x5918080}
if args.target:
    targets={}
    for token in args.target:
        name,value=token.split('=',1)
        if not re.fullmatch(r'[a-z0-9-]+',name) or name in targets:raise ValueError('invalid or duplicate probe name')
        targets[name]=int(value,0)
records=[]
for name,rva in targets.items():
    matches=[(start,end) for start,end,_ in entries if start<=rva<end]
    if len(matches)!=1 or matches[0][0]!=rva:raise ValueError('ambiguous native method range: '+name)
    start,end=matches[0]
    next_method=method_starts[bisect.bisect_right(method_starts,rva)]
    regions=[{'start':hex(start),'endExclusive':hex(end)}]
    # Optimized functions may use several contiguous unwind regions after a
    # conditional register-save prologue. One pdata row is not a whole method.
    while end in starts and end<next_method:
        _,next_end,_=starts[end]
        regions.append({'start':hex(end),'endExclusive':hex(next_end)})
        end=next_end
    if end>next_method:raise ValueError('unwind regions crossed the next metadata method: '+name)
    if end-start>32768:raise ValueError('method exceeds bounded probe: '+name)
    out=root/f'work/visual-continuation/grade-six-{name}-{args.tag}.asm.txt'
    lines=[f'{i.address-base:08x}: {i.mnemonic} {i.op_str}' for i in decoder.disasm(pe.get_data(start,end-start),base+start)]
    out.write_text('\n'.join(lines)+'\n',encoding='utf-8')
    records.append({'name':name,'rva':hex(rva),'endExclusive':hex(end),'size':end-start,'unwindRegions':regions,
        'nextMetadataMethodRva':hex(next_method),'output':str(out)})
out=root/f'work/visual-continuation/grade-six-server-init-ranges-{args.tag}.json'
out.write_text(json.dumps({'binary':str(binary),'rangeSource':'PE exception directory RUNTIME_FUNCTION','records':records},indent=2),encoding='utf-8')
print(json.dumps(records))
