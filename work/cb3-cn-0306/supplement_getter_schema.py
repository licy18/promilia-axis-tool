"""Recover the explicit EBX-carried pointer branch, preserving original schema."""
import json,re
from pathlib import Path
import capstone,pefile
root=Path(__file__).resolve().parent
doc=json.loads((root/'object-schema-v4.json').read_text())
pe=pefile.PE('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll',fast_load=True)
cs=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
enums=set(re.findall(r'(?:public|private|internal) enum ([\w.]+)',(root/'code/dump/dump.cs').read_text(encoding='utf8')))
changes=[]
for name,fields in doc['types'].items():
    for field,item in fields.items():
        if 'unresolved' not in item:continue
        if item['type'] not in ('int','VString') and item['type'] not in enums and item['type'] not in doc['types']:continue
        instructions=list(cs.disasm(pe.get_data(item['getterRva'],384),item['getterRva']))
        # Stop at the first padding boundary, never inspect the next method.
        stop=next((i for i,x in enumerate(instructions) if x.mnemonic=='int3'),len(instructions))
        instructions=instructions[:stop]
        loads=[i for i,x in enumerate(instructions) if x.mnemonic=='mov' and x.op_str=='ebx, dword ptr [rbx]']
        if len(loads)!=1:continue
        tail=instructions[loads[0]+1:]
        copies=[i for i,x in enumerate(tail) if x.mnemonic=='mov' and x.op_str=='ecx, ebx']
        if len(copies)!=1:continue
        idx=copies[0]
        if idx==0 or tail[idx-1].mnemonic!='mov' or not re.fullmatch(r'edx, (?:0x[0-9a-f]+|[0-9]+)',tail[idx-1].op_str):continue
        reads=[x for x in tail[idx:] if x.mnemonic in ('call','jmp') and x.op_str=='0x6a6c680']
        if len(reads)!=1:continue
        offset=int(tail[idx-1].op_str.split(', ')[1],0)
        item.pop('unresolved')
        item.update(offset=offset,readerRva=0x6a6c680,sourcePattern='explicit-ebx-pointer-default-branch')
        changes.append({'type':name,'field':field,**item})
doc['decimalOffsetSupplements']=changes
doc['types']['ConfigMyCurve']['Length']={'type':'MyFloat','getterRva':0x33fd870,'derived':{'operation':'last-curve-key-time','arrayField':'keys'}}
(root/'object-schema-v5.json').write_text(json.dumps(doc,indent=2),encoding='utf8')
print('recovered',len(changes),'remaining',sum('unresolved'in f for t in doc['types'].values() for f in t.values()))
