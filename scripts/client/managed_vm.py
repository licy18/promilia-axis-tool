"""Bounded arithmetic-VM emulation for current CDPH data; no host DLL loading."""
import bisect,struct,sys
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'work/tools/managed-il'))
import pefile,capstone
from unicorn import Uc,UC_ARCH_X86,UC_MODE_64,UC_PROT_READ,UC_PROT_WRITE,UC_PROT_EXEC
from unicorn.x86_const import UC_X86_REG_RCX,UC_X86_REG_RDX,UC_X86_REG_R8,UC_X86_REG_R9,UC_X86_REG_RSP,UC_X86_REG_RIP,UC_X86_REG_EFLAGS

def discover_vm(pe):
    """Resolve the v1 key-check VM from the current binary, not a build RVA."""
    base=pe.OPTIONAL_HEADER.ImageBase
    directory=pe.OPTIONAL_HEADER.DATA_DIRECTORY[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXCEPTION']]
    ranges=list(struct.iter_unpack('<III',pe.get_data(directory.VirtualAddress,directory.Size)))
    starts=[r[0] for r in ranges];magic=[];readers=set()
    decoder=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64);decoder.detail=True
    for section in pe.sections:
        data=section.get_data();position=0
        while (position:=data.find(b'CDPH',position))>=0:magic.append(section.VirtualAddress+position);position+=1
    for section in pe.sections:
        if not section.Characteristics&0x20000000:continue
        data=section.get_data();position=0
        while (position:=data.find(b'\x8d',position))>=0:
            pos=position;position+=1
            if pos+6>len(data) or data[pos+1]&0xc7!=5:continue
            rva=section.VirtualAddress+pos
            if rva+6+struct.unpack_from('<i',data,pos+2)[0] not in magic:continue
            index=bisect.bisect_right(starts,rva)-1
            if index>=0 and ranges[index][0]<=rva<ranges[index][1]:readers.add(ranges[index][0])
    candidates={}
    for reader in readers:
        instructions=list(decoder.disasm(pe.get_data(reader,0x2000),base+reader))
        for index,instruction in enumerate(instructions):
            if instruction.mnemonic!='call' or not instruction.operands or instruction.operands[0].type!=capstone.x86.X86_OP_IMM:continue
            previous=instructions[max(0,index-12):index]
            if not any(i.mnemonic=='mov' and i.op_str=='edx, 0x100' for i in previous) or not any(
              i.mnemonic=='mov' and i.op_str=='dword ptr [rsp + 0x20], 0x10' for i in previous):continue
            entry=instruction.operands[0].imm-base;checksum=None
            for item in instructions[index+1:index+8]:
                if item.mnemonic=='lea' and item.op_str.startswith('rdx, [rip + '):
                    checksum=item.address-base+item.size+item.operands[1].mem.disp;break
            if checksum is None:continue
            table=None
            for item in decoder.disasm(pe.get_data(entry,0x100),base+entry):
                if item.mnemonic not in ['mov','movsxd'] or len(item.operands)!=2:continue
                op=item.operands[1]
                if op.type==capstone.x86.X86_OP_MEM and op.mem.scale==4 and entry<op.mem.disp<entry+0x10000:
                    table=op.mem.disp;break
            if table is None:continue
            targets=struct.unpack('<256I',pe.get_data(table,1024))
            if any(not entry<=target<table for target in targets):continue
            candidates[entry]={'readerRva':reader,'vmRva':entry,'tableRva':table,'checksumRva':checksum}
    if len(candidates)!=1:raise ValueError('CDPH native arithmetic VM missing/ambiguous; keep source for inspection')
    return next(iter(candidates.values()))

class CdphVm:
    def __init__(self,binary=Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')):
        self.binary=binary;self.pe=pefile.PE(str(binary),fast_load=True);self.base=self.pe.OPTIONAL_HEADER.ImageBase
        self.descriptor=discover_vm(self.pe)
        entry=self.descriptor['vmRva'];table=self.descriptor['tableRva'];code_start=entry&~0xfff
        code_size=((table+1024+0xfff)&~0xfff)-code_start
        self.entry=self.base+entry;self.code_start=self.base+code_start
        self.code=self.pe.get_data(code_start,code_size)
        decoder=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
        instructions=list(decoder.disasm(self.pe.get_data(entry,table-entry),self.entry))
        if any(i.mnemonic in ['call','syscall','sysenter','int'] for i in instructions):
            raise ValueError('CDPH arithmetic VM gained an external operation; preserve source for inspection')
        self.emu=Uc(UC_ARCH_X86,UC_MODE_64)
        self.emu.mem_map(self.code_start,code_size,UC_PROT_READ|UC_PROT_WRITE|UC_PROT_EXEC)
        self.emu.mem_write(self.code_start,self.code)
        self.emu.mem_protect(self.code_start,code_size,UC_PROT_READ|UC_PROT_EXEC)
        self.program=0x10000000;self.key=0x10001000;self.data=0x11000000;self.capacity=0x4000000
        self.stack=0x20000000;self.return_address=0x30000000
        self.emu.mem_map(self.program,0x2000,UC_PROT_READ|UC_PROT_WRITE)
        self.emu.mem_map(self.data,self.capacity,UC_PROT_READ|UC_PROT_WRITE)
        self.emu.mem_map(self.stack,0x10000,UC_PROT_READ|UC_PROT_WRITE)
        self.emu.mem_map(self.return_address,0x1000,UC_PROT_READ|UC_PROT_EXEC)
        self.checksum=self.pe.get_data(self.descriptor['checksumRva'],16)

    def decode(self,program,key,data):
        return self._run(program,key,data)

    def decode_chunked(self,program,key,data,chunk_size=256):
        if not data:return b''
        if not isinstance(chunk_size,int) or chunk_size<1 or chunk_size>65536:raise ValueError('CDPH chunk size invalid')
        # No per-chunk timeout threads. Python only partitions the native bulk
        # contract, so relocated clients need no fixed helper-function RVA.
        return b''.join(self._run(program,key,data[i:i+chunk_size]) for i in range(0,len(data),chunk_size))

    def _run(self,program,key,data,chunk_size=None):
        if not 0<len(program)<=4096 or len(key)!=256 or not 0<len(data)<=self.capacity:
            raise ValueError('CDPH VM input exceeds the bounded current format')
        emu=self.emu;rsp=self.stack+0xf000
        emu.mem_write(self.program,bytes(program));emu.mem_write(self.key,bytes(key));emu.mem_write(self.data,bytes(data))
        emu.mem_write(rsp,struct.pack('<Q',self.return_address))
        emu.mem_write(rsp+0x28,struct.pack('<I',len(data)))
        for reg,value in [(UC_X86_REG_RCX,self.program),(UC_X86_REG_RDX,len(program)),(UC_X86_REG_R8,self.key),
                          (UC_X86_REG_R9,self.data),(UC_X86_REG_RSP,rsp),(UC_X86_REG_EFLAGS,0x202)]:emu.reg_write(reg,value)
        chunks=1 if chunk_size is None else (len(data)+chunk_size-1)//chunk_size
        # The instruction limit bounds the pure loop. Avoid spawning a native
        # timeout thread for each tiny row, which costs ~12ms per invocation on
        # this Windows host. The observed bulk loop stays inside these maps.
        count=chunks*(len(program)*128+1024)
        emu.emu_start(self.entry,self.return_address,timeout=0,count=count)
        if emu.reg_read(UC_X86_REG_RIP)!=self.return_address:raise ValueError('CDPH VM did not finish within the instruction/time limit')
        return bytes(emu.mem_read(self.data,len(data)))

def read_package(path,vm):
    data=path.read_bytes()
    if len(data)<0x100 or data[:4]!=b'CDPH' or struct.unpack_from('<I',data,4)[0]!=1:
        raise ValueError('Unsupported CDPH package signature/version')
    flags=struct.unpack_from('<I',data,8)[0]
    if flags not in [0,1]:raise ValueError('Unsupported CDPH encryption mode')
    key=data[16:272];offset=0x110;programs=[]
    for _ in range(8):
        size=struct.unpack_from('<I',data,offset)[0];start=offset+4;end=start+size
        if end>len(data) or not size or size>4096:raise ValueError('CDPH VM program range invalid')
        programs.append(data[start:end]);offset=(end+3)&~3
    check=vm.decode(bytes(range(255,-1,-1)),key,data[offset:offset+16])
    if check!=vm.checksum:raise ValueError('CDPH native key-check text did not match')
    return {'data':data,'flags':flags,'key':key,'programs':programs,'trailerOffset':offset,
      'metadataOffset':struct.unpack_from('<I',data,offset+0x14)[0],
      'metadataSize':struct.unpack_from('<I',data,offset+0x18)[0],
      'sectionCount':struct.unpack_from('<I',data,offset+0x1c)[0]}

