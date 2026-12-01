"""Recover Vector3 getters with explicit hidden-return-buffer ABI."""
import json
from pathlib import Path
import capstone,pefile
root=Path(__file__).resolve().parent
doc=json.loads((root/'object-schema-v3.json').read_text())
pe=pefile.PE('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll',fast_load=True)
cs=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
changes=[]
for name,fields in doc['types'].items():
    for key,field in fields.items():
        if field['type']!='Vector3' or 'unresolved'not in field:continue
        ins=list(cs.disasm(pe.get_data(field['getterRva'],512),field['getterRva']))
        stop=next((i for i,x in enumerate(ins) if x.mnemonic=='int3'),len(ins));ins=ins[:stop]
        loads=[i for i,x in enumerate(ins) if x.mnemonic=='mov' and x.op_str=='edx, dword ptr [rdi]']
        if len(loads)!=1:continue
        i=loads[0];before=ins[max(0,i-3):i]
        offsets=[x for x in before if (x.mnemonic=='xor' and x.op_str=='r8d, r8d') or (x.mnemonic=='mov' and x.op_str.startswith('r8d, 0x'))]
        if len(offsets)!=1 or i+1>=len(ins) or ins[i+1].op_str!='0x6a6e7b0' or ins[i+1].mnemonic!='call':continue
        field.pop('unresolved');field.update(offset=0 if offsets[0].mnemonic=='xor' else int(offsets[0].op_str.split(', ')[1],0),readerRva=0x6a6e7b0,sourcePattern='hidden-return-vector3')
        changes.append({'type':name,'field':key,**field})
doc['vectorSupplements']=changes
(root/'object-schema-v4.json').write_text(json.dumps(doc,indent=2),encoding='utf8')
print('vector getters',len(changes))
