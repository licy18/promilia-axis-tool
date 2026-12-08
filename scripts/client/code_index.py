"""从本次 dump.cs 发现战斗类/方法和字段，不引用历史 RVA 或 TypeDefIndex。"""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

from .formats import FormatError
from .semantic import FOCUS, write_json


CODE_FILTER = re.compile(r'Formula|Damage|Battle|Combat|Fight|Attribute|Property|Skill|Buff|Effect|Equip|Accessory|Hero|Kibo|Pet|Talent|Gene|Rank|Growth|Weak|RecoverSP|Behavior|Element|Bridge|Bullet|Input|TimeScale', re.I)
DECLARATION = re.compile(r'\b(class|struct|enum|interface)\s+([\w`.]+)')
LOCATION = re.compile(r'RVA:\s*(0x[0-9A-Fa-f]+).*?Offset:\s*(0x[0-9A-Fa-f]+)')


def index_code(dump_path: Path, output: Path) -> dict:
    types, current, location = [], None, None
    total_types = 0
    with dump_path.open(encoding='utf-8-sig', errors='strict') as handle:
        for number, line in enumerate(handle, 1):
            declaration = DECLARATION.search(line)
            if declaration and not line.lstrip().startswith('//'):
                total_types += 1
                current = None
                location = None
                if CODE_FILTER.search(declaration[2]):
                    current = {'name': declaration[2], 'kind': declaration[1], 'line': number,
                               'declaration': line.strip(), 'fields': [], 'methods': []}
                    types.append(current)
                continue
            if current is None:
                continue
            rva = LOCATION.search(line)
            if rva:
                location = {'rva': rva[1], 'fileOffset': rva[2], 'line': number}
                continue
            stripped = line.strip()
            if stripped.startswith('//') or not stripped:
                continue
            if '(' in stripped and ')' in stripped and not stripped.startswith('['):
                current['methods'].append({'declaration': stripped, 'line': number,
                                           'location': location})
                location = None
            elif ';' in stripped and not stripped.startswith(('{', '}')):
                current['fields'].append({'declaration': stripped, 'line': number})
    report = {'schemaVersion': 1, 'kind': 'azpr-client-code-index', 'dump': str(dump_path.resolve()),
              'totalTypes': total_types, 'selectedTypes': len(types), 'types': types,
              'runtimeReady': False, 'status': 'indexed' if types else 'partial',
              'note': '声明与 RVA 仅用于定位；公式控制流、调用顺序和数值舍入仍需反汇编/反编译确认。'}
    write_json(output / 'code-index.json', report)
    lines = ['# 战斗二进制解析入口', '', f'来源：`{dump_path.resolve()}`', '',
             '使用本次客户端的声明、字段和 RVA。方法声明不证明其实现；不要移植旧地址。', '']
    for item in types:
        if re.search(r'FormulaUtility|DamageType|FightAttribute|DamageElement|AttrModule|Equipment|Accessory|HeroRank|Pet.*(?:Gene|Grow)', item['name'], re.I):
            lines += [f"## {item['name']}", '', f"dump.cs:{item['line']}", '',
                      *[f"- L{field['line']}: `{field['declaration']}`" for field in item['fields']],
                      *[f"- L{method['line']}: `{method['declaration']}` — {(method['location'] or {}).get('rva', 'RVA 未提供')}" for method in item['methods']], '']
    (output / 'CODE_TARGETS.md').write_text('\n'.join(lines), encoding='utf-8')
    return report


def dump_binary(binary: Path, metadata: Path, dumper: Path, output: Path, timeout=300):
    for source in (binary, metadata, dumper):
        if not source.is_file():
            raise FormatError(f'binary tool/input missing: {source}')
    output.mkdir(parents=True, exist_ok=True)
    command = [str(dumper.resolve()), str(binary.resolve()), str(metadata.resolve()), str(output.resolve())]
    try:
        result = subprocess.run(command, input=b'\n', capture_output=True, timeout=timeout, check=False,
                                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        log = result.stdout + b'\n' + result.stderr
        exit_code = result.returncode
    except subprocess.TimeoutExpired as error:
        log = (error.stdout or b'') + b'\n' + (error.stderr or b'')
        exit_code = None
    (output / 'dumper.log').write_bytes(log)
    complete = exit_code == 0 and (output / 'dump.cs').is_file()
    report = {'kind': 'azpr-client-binary-dump', 'binary': str(binary.resolve()),
              'metadata': str(metadata.resolve()), 'dumper': str(dumper.resolve()),
              'exitCode': exit_code, 'status': 'complete' if complete else 'partial', 'runtimeReady': False}
    write_json(output / 'dump-report.json', report)
    return report
