"""Run only the bounded, call-free byte transform copied from this client.

No LoadLibrary, DLL entrypoint, game process, or client writes.
"""
import ctypes as c
import json
import struct
from pathlib import Path
import capstone
import pefile

ROOT = Path(__file__).resolve().parent
BINARY = Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')
START, END, TABLE = 0x12be1a0, 0x12bfbed, 0x12bfbf0


class Transform:
    def __init__(self):
        pe = pefile.PE(str(BINARY), fast_load=True)
        code = pe.get_data(START, END-START)
        ins = list(capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_64).disasm(code, START))
        allowed = set('mov xor movzx jmp div sub add dec inc push test je nop pop lea and shl shr or not cmp jb ret'.split())
        assert ins[-1].address + ins[-1].size == END
        assert all(i.mnemonic in allowed for i in ins)
        for i in ins:
            if i.mnemonic.startswith('j') and i.op_str != 'rax':
                assert START <= int(i.op_str, 16) < END
        targets = struct.unpack('<256I', pe.get_data(TABLE, 1024))
        assert all(START <= t < END for t in targets)
        assert [(i.address, i.op_str) for i in ins if 'rip' in i.op_str] == [(0x12be1da, 'r15, [rip - 0x12be1e1]')]
        k = c.WinDLL('kernel32', use_last_error=True)
        k.VirtualAlloc.restype = c.c_void_p
        k.VirtualAlloc.argtypes = [c.c_void_p, c.c_size_t, c.c_ulong, c.c_ulong]
        k.VirtualProtect.argtypes = [c.c_void_p, c.c_size_t, c.c_ulong, c.POINTER(c.c_ulong)]
        k.VirtualFree.argtypes = [c.c_void_p, c.c_size_t, c.c_ulong]
        self.k = k
        self.memory = k.VirtualAlloc(None, TABLE+4096, 0x3000, 4)
        if not self.memory:
            raise OSError(c.get_last_error())
        c.memmove(self.memory+START, code, len(code))
        c.memmove(self.memory+TABLE, pe.get_data(TABLE, 1024), 1024)
        old = c.c_ulong()
        if not k.VirtualProtect(self.memory, TABLE+4096, 0x20, c.byref(old)):
            raise OSError(c.get_last_error())
        self.call = c.CFUNCTYPE(None, c.c_void_p, c.c_size_t, c.c_void_p, c.c_void_p, c.c_uint32)(self.memory+START)

    def close(self):
        self.k.VirtualFree(self.memory, 0, 0x8000)


if __name__ == '__main__':
    source = BINARY.parent/'AzurPromilia_Data/il2cpp_data/Metadata/global-metadata.dat'
    data = bytearray(source.read_bytes())
    magic, length = struct.unpack_from('<II', data)
    assert magic == 0x1357feda and 0x148+length <= len(data)
    transform = Transform()
    buf = (c.c_ubyte * len(data)).from_buffer(data)
    address = c.addressof(buf)
    for offset in range(0, length, 64):
        transform.call(address+0x108, 64, address+8, address+0x148+offset, min(64, length-offset))
    transform.close()
    pe = pefile.PE(str(BINARY), fast_load=True)
    expected = pe.get_data(0xf29bd90, 8)
    print('marker',data[0x148:0x150].hex(),'expected',expected.hex(),'metadata',data[0x150:0x160].hex())
    assert data[0x148:0x150] == expected
    (ROOT/'global-metadata.decoded.dat').write_bytes(data[0x150:0x148+length])
    print('decoded',length-8)
