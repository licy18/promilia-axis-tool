"""Read-only stop dispatch disassembly from the currently installed image."""
import hashlib
import argparse
import json
from pathlib import Path

import capstone
import pefile

root = Path(__file__).resolve().parent
repo = root.parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--out', default='independent-stop-dispatch')
args = parser.parse_args()
out = repo / 'work/visual-continuation' / args.out
if out.resolve().parent != (repo / 'work/visual-continuation').resolve():
    raise ValueError('output must remain under visual-continuation')
out.mkdir(exist_ok=True)
binary = Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')
data = binary.read_bytes()
pe = pefile.PE(data=data, fast_load=True)
base = pe.OPTIONAL_HEADER.ImageBase
methods = json.loads((repo / 'work/cb3-cn-0306/code/dump/script.json').read_text(encoding='utf-8'))['ScriptMethod']
addresses = sorted({m['Address'] for m in methods if m['Address'] > 0})
names_by_address = {}
for m in methods:
    names_by_address.setdefault(m['Address'], set()).add(m['Name'])
requested = [
    'AliveSkillSystem$$Lens.Gameplay.Modules.BigWorld.ITransmit.OnTransmit',
    'AliveSkillSystem$$OnSkillStop',
    'AliveSkillSystem$$OnBeforeUpdate',
    'AliveSkillSystem$$OnLateUpdate',
    'AliveSkillSystem$$OnManualUpdate',
    'SubSkillPlayer$$HandleFrameUpdateFailure',
    'IndependentEntity$$OnUpdate',
    'SubSkillPlayer$$Stop',
    'AliveSkillSystem$$InterruptSkill',
    'SkillPlayer$$Stop',
    'SkillPlayer$$IsInSkill',
    'SubSkillPlayer$$LateUpdate',
    'AliveEntity$$OnUpdate',
    'SkillStopTransmitArgs$$OnReset',
    'SubSkillPlayer$$ProcessNonFixedUpdate',
    'SubSkillPlayer$$ProcessFixedUpdateFrame',
    'Entity$$OnUpdate',
    'Entity$$Transmit',
    'AliveEntity$$Transmit',
    'AliveSkillSystem$$OnUpdateDeltaTime',
    'EntityManager$$RemoveEntityWithEntityId',
    'EntityManager$$LastPostRemoveEntityWithEntityId',
    'SkillProperty$$GetMappedSkillId',
]
decoder = capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_64)
decoder.detail = True
rows = []
for suffix in requested:
    if sum(m['Name'].endswith('.' + suffix) for m in methods) != 1:
        raise ValueError(f'method missing or ambiguous: {suffix}')
for suffix in requested:
    matched = [m for m in methods if m['Name'].endswith('.' + suffix)]
    if len(matched) != 1:
        raise ValueError((suffix, len(matched)))
    method = matched[0]
    rva = method['Address']
    end = next(a for a in addresses if a > rva)
    body = pe.get_data(rva, end-rva)
    calls = []
    lines = []
    for ins in decoder.disasm(body, base+rva):
        line = f'{ins.address-base:08x}: {ins.mnemonic} {ins.op_str}'
        if ins.mnemonic == 'call' and ins.operands[0].type == capstone.x86_const.X86_OP_IMM:
            target = ins.operands[0].imm-base
            names = sorted(names_by_address.get(target, set()))
            if names:
                line += ' ; ' + ' | '.join(names[:3])
            calls.append({'rva': hex(ins.address-base), 'targetRva': hex(target), 'recordedNames': names})
        lines.append(line)
    file = out / (suffix.replace('$$', '-').replace('.', '-')+'.asm.txt')
    if file.exists():
        raise FileExistsError(file)
    file.write_text('\n'.join(lines)+'\n', encoding='utf-8')
    rows.append({'name': method['Name'], 'rva': hex(rva), 'endRva': hex(end),
                 'bytes': len(body), 'sha256': hashlib.sha256(body).hexdigest(),
                 'disassembly': str(file), 'calls': calls})
manifest = out / 'manifest.json'
if manifest.exists():
    raise FileExistsError(manifest)
manifest.write_text(json.dumps({'binary': str(binary), 'bytes': len(data),
    'sha256': hashlib.sha256(data).hexdigest(), 'annotationBuild': '2160028',
    'scope': 'current-image bodies at recorded method RVAs; names/boundaries require flow validation',
    'methods': rows}, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(json.dumps([{'name': r['name'], 'rva': r['rva'], 'bytes': r['bytes'], 'calls': len(r['calls'])} for r in rows], indent=2))
