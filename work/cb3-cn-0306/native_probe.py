"""Read-only current-binary disassembly and RIP-relative address references."""
import argparse
import bisect
import re
import struct
from pathlib import Path
import capstone
import pefile

p = argparse.ArgumentParser()
p.add_argument('--binary', default='C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')
p.add_argument('--xref', type=lambda x: int(x, 0))
p.add_argument('--rva', type=lambda x: int(x, 0))
p.add_argument('--size', type=lambda x: int(x, 0), default=2048)
a = p.parse_args()
pe = pefile.PE(a.binary, fast_load=True)
data = Path(a.binary).read_bytes()
base = pe.OPTIONAL_HEADER.ImageBase
if a.xref is not None:
    for sec in pe.sections:
        if not sec.Characteristics & 0x20000000:
            continue
        b = data[sec.PointerToRawData:sec.PointerToRawData + sec.SizeOfRawData]
        for m in re.finditer(rb'[\x48\x4c\x44\x40]?[\x8d\x8b\x89][\x05\x0d\x15\x1d\x25\x2d\x35\x3d]', b):
            start = m.start()
            end = m.end() + 4
            if end <= len(b) and sec.VirtualAddress + end + struct.unpack_from('<i', b, m.end())[0] == a.xref:
                print(hex(sec.VirtualAddress + start))
if a.rva is not None:
    decoder = capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_64)
    for ins in decoder.disasm(pe.get_data(a.rva, a.size), base + a.rva):
        print(f'{ins.address-base:08x}: {ins.mnemonic} {ins.op_str}')
