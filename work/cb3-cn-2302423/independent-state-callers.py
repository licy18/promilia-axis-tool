"""Read-only current-image CALL references, annotated with the recorded dump."""
import bisect
import json
import struct
from pathlib import Path
import pefile

root = Path(__file__).resolve().parent
repo = root.parents[1]
binary = Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')
pe = pefile.PE(str(binary), fast_load=True)
data = binary.read_bytes()
methods = json.loads((repo / 'work/cb3-cn-0306/code/dump/script.json').read_text(encoding='utf-8'))['ScriptMethod']
methods = sorted((m for m in methods if m['Address'] > 0), key=lambda m: m['Address'])
addresses = [m['Address'] for m in methods]
target = 0x598db90
calls = []
for section in pe.sections:
    if not section.Characteristics & 0x20000000:
        continue
    raw = data[section.PointerToRawData:section.PointerToRawData+section.SizeOfRawData]
    index = raw.find(b'\xe8')
    while index >= 0:
        if index+5 <= len(raw):
            rva = section.VirtualAddress+index
            if rva+5+struct.unpack_from('<i', raw, index+1)[0] == target:
                position = bisect.bisect_right(addresses, rva)-1
                method = methods[position]
                calls.append({'callRva': hex(rva), 'nearestRecordedMethodRva': hex(method['Address']),
                              'nearestRecordedMethod': method['Name'], 'offsetIntoRecordedMethod': rva-method['Address']})
        index = raw.find(b'\xe8', index+1)
result = {'binary': str(binary), 'targetRva': hex(target), 'annotationBuild': '2160028',
          'scope': 'raw CALL candidates; caller boundaries and control flow require disassembly validation', 'calls': calls}
(root / 'independent-state-callers.json').write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(json.dumps(result, ensure_ascii=False, indent=2))
