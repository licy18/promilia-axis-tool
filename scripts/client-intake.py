#!/usr/bin/env python3
"""未知客户端探查、导出与差异入口：只在指定的新目录生成数据。"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from client.formats import FormatError
from client.code_index import dump_binary, index_code
from client.action_intake import run_actions
from client.action_compare import compare_actions
from client.effect_compiler import run_effects
from client.control_supplement import compile_control_supplement
from client.intake import (DEFAULT_BATTLE_FILTER, DEFAULT_LUA_FILTER, ensure_output, inspect_client,
                           resolve_decompiler, resolve_java_fallback, run_ingest)
from client.semantic import compare_snapshots, project_snapshot, read_json, write_json


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    for name in ('probe', 'ingest'):
        command = commands.add_parser(name)
        command.add_argument('--input', type=Path, required=True, help='client root, *_Data, .res, package dir or manifest')
        command.add_argument('--out', type=Path, required=True, help='new output directory outside the source')
        command.add_argument('--manifest', action='append', default=[], help='explicit manifest filename or absolute path for ambiguous packages')
        if name == 'ingest':
            command.add_argument('--client-id', required=True)
            command.add_argument('--resume', action='store_true')
            command.add_argument('--unity', action='store_true', help='also export battle Unity type trees (requires UnityPy)')
            command.add_argument('--unity-profile', type=Path, help='container decoding settings; never combat rules')
            command.add_argument('--battle-filter', default=DEFAULT_BATTLE_FILTER)
            command.add_argument('--jobs', type=int, default=4)
            command.add_argument('--lua-mode', choices=('battle', 'all', 'bytecode'), default='battle')
            command.add_argument('--lua-filter', default=DEFAULT_LUA_FILTER)
            command.add_argument('--unluac')
            command.add_argument('--extractor', help='optional tool directory for Lua decompiler, not a data source')
            command.add_argument('--decompile-timeout', type=int, default=10)
    command = commands.add_parser('diff')
    command.add_argument('--before', type=Path, required=True)
    command.add_argument('--after', type=Path, required=True)
    command.add_argument('--out', type=Path, required=True)
    command = commands.add_parser('project')
    command.add_argument('--input', type=Path, required=True)
    command.add_argument('--out', type=Path, required=True)
    command.add_argument('--mapping', type=Path)
    command = commands.add_parser('actions', help='discover action candidates from exported client objects')
    command.add_argument('--input', type=Path, required=True)
    command.add_argument('--out', type=Path, required=True)
    command.add_argument('--resume', action='store_true')
    command.add_argument('--mapping', type=Path, help='explicit table/owner layout for changed client schemas')
    command.add_argument('--owner', action='append', default=[], help='optional hero:ID, kibo:ID or numeric ID; default discovers every source row')
    command.add_argument('--dependencies', action='append', type=Path, default=[], help='additional Unity export root from the same client')
    command.add_argument('--resolve-dependencies', action='store_true', help='read this snapshot\'s manifest slices to supplement MonoScripts')
    command.add_argument('--unity-profile', type=Path)
    command.add_argument('--code-index', type=Path)
    command = commands.add_parser('actions-compare', help='compare generated candidates with an independent existing mechanics package')
    command.add_argument('--input', type=Path, required=True)
    command.add_argument('--baseline', type=Path, required=True)
    command.add_argument('--out', type=Path, required=True)
    command = commands.add_parser('controls', help='compile selected controls from an existing read-only source index')
    command.add_argument('--input', type=Path, required=True)
    command.add_argument('--out', type=Path, required=True)
    command.add_argument('--control', type=int, action='append', required=True)
    command = commands.add_parser('effects', help='compile source effect, formula and lifecycle declarations')
    command.add_argument('--input', type=Path, required=True)
    command.add_argument('--out', type=Path, required=True)
    command.add_argument('--profile', type=Path)
    command.add_argument('--supplement', type=Path)
    command = commands.add_parser('code')
    inputs = command.add_mutually_exclusive_group(required=True)
    inputs.add_argument('--dump', type=Path, help='dump.cs produced from this client')
    inputs.add_argument('--binary', type=Path, help='GameAssembly.dll from this client')
    command.add_argument('--metadata', type=Path)
    command.add_argument('--dumper', type=Path)
    command.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    args.out = args.out.resolve()
    if args.command in ('probe', 'ingest', 'project', 'actions', 'actions-compare', 'effects', 'controls'):
        args.input = args.input.resolve()
        if not args.input.exists():
            raise FormatError(f'input missing: {args.input}')
    if args.command == 'probe':
        ensure_output(args.input, args.out)
        result = inspect_client(args.input, args.manifest)
        write_json(args.out / 'probe.json', result)
        write_json(args.out / 'needed-pack-files.json', [issue for issue in result['issues']
                   if issue.get('code') in ('pack-missing', 'pack-size-mismatch')])
        summary = {key: value for key, value in result.items() if key != 'records'}
        summary['logicalBundleCount'] = len(result['records'])
    elif args.command == 'ingest':
        if not 1 <= args.jobs <= 32 or args.decompile_timeout <= 0:
            raise FormatError('jobs must be 1..32 and decompile-timeout must be positive')
        result = run_ingest(args.input, args.out, client_id=args.client_id, manifests=args.manifest,
                            resume=args.resume, unity=args.unity, battle_filter=args.battle_filter,
                            jobs=args.jobs, timeout=args.decompile_timeout,
                            unity_profile=read_json(args.unity_profile) if args.unity_profile else None,
                            lua_mode=args.lua_mode, lua_filter=args.lua_filter,
                            java_fallback=resolve_java_fallback(args.extractor),
                            decompiler=resolve_decompiler(args.unluac, args.extractor))
        summary = {key: value for key, value in result.items() if key not in ('failures', 'issues')}
    elif args.command == 'diff':
        before, after = args.before.resolve(), args.after.resolve()
        if not before.is_dir() or not after.is_dir():
            raise FormatError('before and after must be existing snapshot/Assets directories')
        ensure_output(before, args.out)
        if args.out == after or args.out.is_relative_to(after) or after.is_relative_to(args.out):
            raise FormatError('diff output must be separate from both inputs')
        result = compare_snapshots(before, after, args.out)
        summary = {key: value for key, value in result.items() if key not in ('changes', 'resourceChanges')}
    elif args.command == 'actions-compare':
        ensure_output(args.input, args.out)
        baseline = args.baseline.resolve()
        if not baseline.is_file() or baseline.is_relative_to(args.out):
            raise FormatError('baseline must be an existing independent input file')
        result = compare_actions(args.input, baseline, args.out)
        summary = {k: v for k, v in result.items() if k not in ('matches', 'differences', 'missing', 'inventoryOnlyMatches')}
        summary['inventoryOnlyMatches'] = len(result['inventoryOnlyMatches'])
    elif args.command == 'controls':
        result = compile_control_supplement(args.input, args.out, args.control)
        summary = result
    elif args.command == 'effects':
        result = run_effects(args.input, args.out, args.profile, args.supplement)
        summary = result
    elif args.command == 'actions':
        result = run_actions(args.input, args.out, resume=args.resume,
                             mapping=read_json(args.mapping) if args.mapping else None,
                             owners=args.owner, dependency_roots=args.dependencies,
                             resolve_dependencies=args.resolve_dependencies,
                             unity_profile=read_json(args.unity_profile) if args.unity_profile else None,
                             code_index=args.code_index)
        summary = result
    elif args.command == 'project':
        ensure_output(args.input, args.out)
        result = project_snapshot(args.input, args.out, args.mapping)
        summary = {'status': 'candidate-exported', 'runtimeReady': False,
                   'collections': list(result['collections']), 'rawTableCount': len(result['rawTables'])}
    else:
        source = (args.dump or args.binary).resolve()
        if not source.is_file():
            raise FormatError(f'code input missing: {source}')
        ensure_output(source, args.out)
        if args.binary:
            if not args.metadata or not args.dumper:
                raise FormatError('--binary requires --metadata and --dumper')
            result = dump_binary(args.binary, args.metadata, args.dumper, args.out / 'dump')
            if result['status'] == 'partial':
                print(json.dumps(result, ensure_ascii=False, indent=2))
                return 2
            source = args.out / 'dump' / 'dump.cs'
        result = index_code(source, args.out)
        summary = {key: value for key, value in result.items() if key != 'types'}
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 2 if result.get('status') == 'partial' else 0


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    try:
        sys.exit(main())
    except (ValueError, OSError) as error:
        print(f'client-intake: {error}', file=sys.stderr)
        sys.exit(1)
