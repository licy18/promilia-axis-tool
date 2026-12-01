"""Locate current native references to the extracted managed-package signature."""
import bisect,json,struct
from pathlib import Path
import capstone,pefile
root=Path(__file__).resolve().parents[2]
binary=Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')
pe=pefile.PE(str(binary),fast_load=True);base=pe.OPTIONAL_HEADER.ImageBase
directory=pe.OPTIONAL_HEADER.DATA_DIRECTORY[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXCEPTION']]
ranges=list(struct.iter_unpack('<III',pe.get_data(directory.VirtualAddress,directory.Size)));starts=[r[0] for r in ranges]
targets=[]
for section in pe.sections:
 data=section.get_data();position=0
 while (position:=data.find(b'CDPH',position))>=0:
  targets.append(section.VirtualAddress+position);position+=1
if not targets:raise ValueError('No native package signature reference')
records=[];cs=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
for section in pe.sections:
 if not section.Characteristics&0x20000000:continue
 data=section.get_data()
 for opcode in [b'\x8d',b'\x8b']:
  position=0
  while (position:=data.find(opcode,position))>=0:
   pos=position;position+=1
   if pos+6>len(data) or data[pos+1]&0xc7!=5:continue
   rva=section.VirtualAddress+pos
   target=rva+6+struct.unpack_from('<i',data,pos+2)[0]
   if target not in targets:continue
   index=bisect.bisect_right(starts,rva)-1
   if index<0 or not ranges[index][0]<=rva<ranges[index][1]:continue
   start,end,_=ranges[index]
   instructions=list(cs.disasm(pe.get_data(start,end-start),base+start))
   hits=[i for i,x in enumerate(instructions) if x.address-base<=rva<x.address-base+x.size]
   if not hits:continue
   n=hits[0];out=root/f'work/visual-continuation/managed-package-signature-caller-{start:x}-20261017.asm.txt'
   out.write_text('\n'.join(f'{i.address-base:08x}: {i.mnemonic} {i.op_str}' for i in instructions)+'\n',encoding='utf-8')
   records.append({'referenceRva':hex(rva),'target':hex(target),'start':hex(start),'endExclusive':hex(end),
     'output':str(out),'context':[f'{i.address-base:08x}: {i.mnemonic} {i.op_str}' for i in instructions[max(0,n-4):n+12]]})
out=root/'work/visual-continuation/managed-package-native-readers-245-20261017.json'
out.write_text(json.dumps({'binary':str(binary),'signatureRvas':[hex(t) for t in targets],'references':records},indent=2)+'\n',encoding='utf-8')
print(json.dumps({'output':str(out),'signatureRvas':[hex(t) for t in targets],'references':records}))
