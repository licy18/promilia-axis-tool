"""Find actual scalar writes to the current PlayerData energy offset, not only setter calls."""
import bisect,json,struct
from pathlib import Path
import pefile,capstone
from capstone import x86_const

root=Path(__file__).resolve().parents[2]
binary=Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')
pe=pefile.PE(str(binary),fast_load=True)
directory=pe.OPTIONAL_HEADER.DATA_DIRECTORY[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXCEPTION']]
ranges=list(struct.iter_unpack('<III',pe.get_data(directory.VirtualAddress,directory.Size)))
starts=[r[0] for r in ranges]
metadata=json.loads((root/'work/cb3-cn-0306/code/dump/script.json').read_text(encoding='utf-8'))
methods={}
for method in metadata['ScriptMethod']:methods.setdefault(method['Address'],method['Name'])
method_starts=sorted(methods)
decoder=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
decoder.detail=True
candidates=set()
for section in pe.sections:
    if not section.Characteristics&0x20000000:continue
    data=section.get_data();position=0
    while (position:=data.find(struct.pack('<i',0x3cc),position))>=0:
        rva=section.VirtualAddress+position;position+=1
        index=bisect.bisect_right(starts,rva)-1
        if index>=0 and ranges[index][0]<=rva<ranges[index][1]:candidates.add(ranges[index][:2])
records=[]
for start,end in sorted(candidates):
    instructions=list(decoder.disasm(pe.get_data(start,end-start),pe.OPTIONAL_HEADER.ImageBase+start))
    for index,instruction in enumerate(instructions):
        operands=instruction.operands
        if not any(o.type==x86_const.X86_OP_MEM and o.mem.disp==0x3cc and o.access&capstone.CS_AC_WRITE and
                   o.mem.base not in [x86_const.X86_REG_RSP,x86_const.X86_REG_RBP] for o in operands):continue
        method=method_starts[bisect.bisect_right(method_starts,start)-1]
        records.append({'rva':hex(instruction.address-pe.OPTIONAL_HEADER.ImageBase),'unwindStart':hex(start),
          'nearestMetadataMethod':methods[method],'metadataRva':hex(method),'instruction':instruction.mnemonic+' '+instruction.op_str,
          'context':[f'{i.address-pe.OPTIONAL_HEADER.ImageBase:08x}: {i.mnemonic} {i.op_str}' for i in instructions[max(0,index-12):index+5]]})
out=root/'work/visual-continuation/switch-energy-field-writers-245-20261017.json'
out.write_text(json.dumps({'binary':str(binary),'fieldOffset':'0x3cc','records':records},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
selected=[r for r in records if any(t in r['nearestMetadataMethod'].lower() for t in ['playerdata','switch','spelement'])]
print(json.dumps({'output':str(out),'candidateFunctions':len(candidates),'writers':len(records),'relevant':selected},ensure_ascii=False))
