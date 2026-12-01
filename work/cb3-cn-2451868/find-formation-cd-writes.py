"""Locate native MOVSD object-field writes at offset 0x88, retaining source RVAs."""
import bisect,json,struct
from pathlib import Path
import pefile,capstone
root=Path(__file__).resolve().parents[2]
pe=pefile.PE('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll',fast_load=True)
directory=pe.OPTIONAL_HEADER.DATA_DIRECTORY[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXCEPTION']]
ranges=list(struct.iter_unpack('<III',pe.get_data(directory.VirtualAddress,directory.Size)))
starts=[r[0] for r in ranges]
metadata=json.loads((root/'work/cb3-cn-0306/code/dump/script.json').read_text(encoding='utf-8'))
methods={}
for method in metadata['ScriptMethod']:methods.setdefault(method['Address'],method['Name'])
method_starts=sorted(methods)
decoder=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
records=[]
for section in pe.sections:
    if not section.Characteristics&0x20000000:continue
    data=section.get_data();position=0
    while (position:=data.find(b'\xf2\x0f\x11',position))>=0:
        pos=position;position+=1
        if pos+9>=len(data) or data[pos+3]&0xc0!=0x80:continue
        sib=(data[pos+3]&7)==4
        displacement=pos+4+int(sib)
        if struct.unpack_from('<i',data,displacement)[0]!=0x88:continue
        rva=section.VirtualAddress+pos
        index=bisect.bisect_right(starts,rva)-1
        start,end,_=ranges[index]
        if not start<=rva<end:continue
        instructions=list(decoder.disasm(pe.get_data(start,end-start),pe.OPTIONAL_HEADER.ImageBase+start))
        hits=[i for i,item in enumerate(instructions) if item.mnemonic=='movsd' and item.address-pe.OPTIONAL_HEADER.ImageBase<=rva<item.address-pe.OPTIONAL_HEADER.ImageBase+item.size]
        if not hits:continue
        n=hits[0];instruction=instructions[n]
        if '[rsp +' in instruction.op_str or '[rbp +' in instruction.op_str:continue
        method=method_starts[bisect.bisect_right(method_starts,start)-1]
        records.append({'rva':hex(rva),'unwindStart':hex(start),'nearestMetadataMethod':methods[method],'metadataRva':hex(method),
            'context':[f'{i.address-pe.OPTIONAL_HEADER.ImageBase:08x}: {i.mnemonic} {i.op_str}' for i in instructions[max(0,n-6):n+2]]})
out=root/'work/visual-continuation/formation-cd-field-writers-20261017.json'
out.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
selected=[r for r in records if any(t in r['nearestMetadataMethod'].lower() for t in ['formation','myplayer','switchhero'])]
print(json.dumps({'candidates':len(records),'relevant':selected},ensure_ascii=False))
