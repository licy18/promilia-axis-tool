"""Find direct callers in all executable sections of the current binary."""
import argparse,bisect,json,re,struct
from pathlib import Path
import pefile,capstone

root=Path(__file__).resolve().parents[2]
binary=Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')
pe=pefile.PE(str(binary),fast_load=True)
sections=[s for s in pe.sections if s.Characteristics&0x20000000]
parser=argparse.ArgumentParser()
parser.add_argument('--target',type=lambda value:int(value,0),default=0x184c530)
parser.add_argument('--stem',default='input-ignore-direct-callers-20261017')
args=parser.parse_args()
if not re.fullmatch(r'[a-z0-9-]+',args.stem):raise ValueError('Invalid output stem')
target=args.target
directory=pe.OPTIONAL_HEADER.DATA_DIRECTORY[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXCEPTION']]
ranges=list(struct.iter_unpack('<III',pe.get_data(directory.VirtualAddress,directory.Size)))
starts=[r[0] for r in ranges]
names={};address=None
for line in (root/'work/cb3-cn-0306/code/dump/dump.cs').open(encoding='utf-8'):
    match=re.search(r'// RVA: 0x([0-9a-fA-F]+)',line)
    if match:address=int(match[1],16)
    elif address is not None and line.strip() and not line.lstrip().startswith(('//','[')):
        names.setdefault(address,line.strip());address=None
decoder=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
records=[]
for section in sections:
    data=section.get_data();position=0
    while (position:=data.find(b'\xe8',position))>=0:
        rva=section.VirtualAddress+position
        if position+5<=len(data) and rva+5+struct.unpack_from('<i',data,position+1)[0]==target:
            index=bisect.bisect_right(starts,rva)-1
            start,end,_=ranges[index]
            if start<=rva<end:
                instructions=list(decoder.disasm(pe.get_data(start,end-start),pe.OPTIONAL_HEADER.ImageBase+start))
                hits=[n for n,i in enumerate(instructions) if i.address-pe.OPTIONAL_HEADER.ImageBase==rva and i.mnemonic=='call']
                if hits:
                    n=hits[0]
                    records.append({'callRva':hex(rva),'unwindStart':hex(start),'method':names.get(start),
                        'context':[f'{i.address-pe.OPTIONAL_HEADER.ImageBase:08x}: {i.mnemonic} {i.op_str}' for i in instructions[max(0,n-8):n+2]]})
        position+=1
output=root/f'work/visual-continuation/{args.stem}.json'
output.write_text(json.dumps({'binary':str(binary),'target':hex(target),'callers':records},indent=2),encoding='utf-8')
print(json.dumps(records))
