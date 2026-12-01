"""Record native getter offsets from this client's dump and binary."""
import json,re
from pathlib import Path
import capstone,pefile
root=Path(__file__).resolve().parent
dump=(root/'code/dump/dump.cs').read_text(encoding='utf8')
pe=pefile.PE('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll',fast_load=True)
cs=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
result={}
for match in re.finditer(r'public struct (\w+) : IAzurConfig[^\n]*\n\{(.*?)\n\}',dump,re.S):
    name,body=match.groups()
    props=re.findall(r'public ([\w<>., ]+) (\w+) \{ get; \}',body)
    methods=list(re.finditer(r'// RVA: (0x[\dA-F]+)[^\n]*\n\s*public ([\w<>., ]+) get_(\w+)\(\)',body))
    fields={}
    for m in methods:
        rva=int(m[1],16);kind=m[2];prop=m[3]
        if prop in ('pointerOffset','isValidConfig','bodySize','fingerprint') or kind=='string':continue
        later=[int(x[1],16) for x in re.finditer(r'// RVA: (0x[\dA-F]+)',body) if int(x[1],16)>rva]
        end=min(later,default=rva+256)
        ins=list(cs.disasm(pe.get_data(rva,min(end-rva,512)),rva))
        # Default non-hotpatch read path always loads the wrapper's pointer into ECX.
        starts=[i for i,x in enumerate(ins) if x.mnemonic=='mov' and x.op_str=='ecx, dword ptr [rbx]']
        if not starts:
            fields[prop]={'type':kind,'getterRva':rva,'unresolved':'no-default-pointer-load'};continue
        tail=ins[starts[0]:]
        moves=[x for x in ins[:starts[0]+6] if (x.mnemonic=='mov' and x.op_str.startswith('edx, ')) or (x.mnemonic=='xor' and x.op_str=='edx, edx')]
        moves=[x for x in moves if x.op_str=='edx, edx' or re.fullmatch(r'edx, (0x[0-9a-f]+|\d+)',x.op_str)]
        reads=[x for x in tail if x.mnemonic in ('jmp','call') and re.fullmatch('0x[0-9a-f]+',x.op_str)]
        if not moves or not reads:
            fields[prop]={'type':kind,'getterRva':rva,'unresolved':'no-direct-offset-read'};continue
        offset=0 if moves[-1].mnemonic=='xor' else int(moves[-1].op_str.split(', ')[1],0)
        fields[prop]={'type':kind,'offset':offset,'getterRva':rva,'readerRva':int(reads[0].op_str,0)}
    result[name]=fields
(root/'object-schema.json').write_text(json.dumps({'sourceDump':'code/dump/dump.cs','runtimeReady':False,'types':result},indent=2),encoding='utf8')
print('types',len(result),'fields',sum(len(v) for v in result.values()),'unresolved',sum('unresolved'in x for v in result.values() for x in v.values()))
