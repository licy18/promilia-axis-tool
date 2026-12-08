from __future__ import annotations

import base64
import contextlib
import concurrent.futures
import io
import json
import re
import shutil
import subprocess
import time
import zlib
from collections import Counter
from pathlib import Path

from .formats import FormatError, detect_payload, detect_protobuf_descriptor, parse_lrgb, read_manifest, safe_child
from .semantic import build_catalog, project_snapshot, read_json, write_json


DEFAULT_BATTLE_FILTER = r'resourcesassets_config_battle|skill_control|damageelement|battle.*(?:formula|property)'
DEFAULT_LUA_FILTER = r'configshell|lua_64_src_.*(?:battle|combat|damage|buff|formula|skill)'
MECHANISM_DEPENDENCY_FILTER = r'battle|subskill|monoscripts'


def lua_decompiler_issue(text: str):
    # Known unluac-rs false success: a generated local is immediately called
    # without being assigned. Preserve the output, but do not publish it as
    # usable source just because the native process exited with code zero.
    match = re.search(r'\blocal\s+(r\d+_\d+)\s*\n\s*\1\s*\(', text)
    if match:return f'Lua decompilation calls an uninitialized local ({match[1]})'
    # Observed moduleTransformationSystemSkillBtn: unluac-rs loses the
    # skill.coolDown assignment, then passes nil.coolTime to GetFloat.
    # Keep this narrow: initialized receivers and short-circuit nil guards
    # must remain valid; this is not a general Lua semantic validator.
    match=re.search(r'\blocal[ \t]+(r\d+_\d+)[ \t]*\r?\n[ \t]*local[ \t]+r\d+_\d+[ \t]*=[ \t]*[A-Za-z_][\w.:]*[ \t]*\([ \t]*\1[ \t]*[.\[]',text)
    return f'Lua decompilation dereferences an uninitialized local ({match[1]})' if match else None


def select_mechanism_dependencies(records, selected):
    """Follow asset dependencies, not the reverse-reference pool; leave other media explicit."""
    by_id = {(r['package'], r['index']): r for r in records}
    selected_keys = {(r['package'], r['index']) for r in selected}
    pending = list(selected)
    added, deferred = [], {}
    while pending:
        record = pending.pop()
        for index in record.get('dependencyIds', []):
            key = record['package'], index
            dependency = by_id.get(key)
            if key in selected_keys:
                continue
            if dependency and re.search(MECHANISM_DEPENDENCY_FILTER, dependency['logicalPath'], re.I):
                selected_keys.add(key)
                pending.append(dependency)
                added.append(dependency)
            else:
                deferred[key] = {'package': key[0], 'index': key[1],
                                 'logicalPath': dependency.get('logicalPath') if dependency else None,
                                 'reason': 'outside-mechanism-path-filter' if dependency else 'dependency-record-missing'}
    return added, list(deferred.values())


def manifest_candidates(directory: Path) -> list[Path]:
    candidates = []
    for file in sorted(directory.iterdir()):
        if file.suffix.lower() not in ('.bytes', '.manifest', '.bin') or not file.is_file():
            continue
        with file.open('rb') as handle:
            magic = handle.read(4)
        if magic == b'OOY\0' or re.search(r'_package_.+\.bytes$', file.name):
            candidates.append(file)
    return candidates


def hotfix_directory(directory: Path) -> Path | None:
    if directory.parent.name == '.res' and directory.parent.parent.name == 'StreamingAssets':
        return directory.parent.parent.parent / '.res' / directory.name
    return None


def installed_manifests(directory: Path) -> list[Path]:
    manifests = manifest_candidates(directory)
    hotfix = hotfix_directory(directory)
    if hotfix and (hotfix / 'ManifestFiles').is_dir():
        manifests += manifest_candidates(hotfix / 'ManifestFiles')
    return manifests


def discover_packages(source: Path) -> list[Path]:
    if source.is_file():
        if source.parent.name == 'ManifestFiles' and source.parents[2].name == '.res':
            builtin = source.parents[3] / 'StreamingAssets' / '.res' / source.parents[1].name
            if builtin.is_dir():
                return [builtin]
        return [source.parent]
    if (source / 'ManifestFiles').is_dir() and source.parent.name == '.res':
        builtin = source.parent.parent / 'StreamingAssets' / '.res' / source.name
        if builtin.is_dir():
            return [builtin]
    if source.name == '.res' and source.parent.name != 'StreamingAssets':
        builtin = source.parent / 'StreamingAssets' / '.res'
        if builtin.is_dir():
            source = builtin
    candidates = [source / 'StreamingAssets' / '.res', source / '.res', source]
    candidates += [item / 'StreamingAssets' / '.res' for item in source.glob('*_Data') if item.is_dir()]
    for candidate in candidates:
        if not candidate.is_dir():
            continue
        if manifest_candidates(candidate) or (candidate / 'BuildinCatalog.json').is_file():
            return [candidate]
        packages = [item for item in sorted(candidate.iterdir()) if item.is_dir() and
                    (installed_manifests(item) or (item / 'BuildinCatalog.json').is_file())]
        if packages:
            return packages
    return []


def ensure_output(source: Path, output: Path, resume=False):
    if output == source or source.is_relative_to(output) or output.is_relative_to(source):
        raise FormatError('input and output directories must be separate (no nesting)')
    if output.exists() and any(output.iterdir()) and not resume:
        raise FormatError(f'output is not empty: {output}; use a new directory or --resume for the same source')
    output.mkdir(parents=True, exist_ok=True)


def file_stamp(path: Path):
    stat = path.stat()
    return {'size': stat.st_size, 'mtimeNs': stat.st_mtime_ns}


def inspect_client(source: Path, manifest_choices: list[str] | None = None) -> dict:
    packages, issues, records = [], [], []
    choices = set(manifest_choices or [])
    if source.is_file():
        choices.add(str(source))
    matched_choices = set()
    for package_dir in discover_packages(source):
        manifests = [source] if source.is_file() else installed_manifests(package_dir)
        explicit = [item for item in manifests if item.name in choices or str(item) in choices]
        if explicit:
            for item in explicit:
                matched_choices.update({item.name, str(item)} & choices)
            manifests = explicit
        elif hotfix_directory(package_dir) and len(manifests) > 1:
            versions = [(re.search(r'_(\d+)\.bytes$', p.name), p) for p in manifests]
            if all(match for match, _ in versions):
                manifests = [max(versions, key=lambda item: (int(item[0].group(1)), item[1].parent.name == 'ManifestFiles'))[1]]
        package = {'directory': str(package_dir), 'name': package_dir.name}
        packages.append(package)
        if len(manifests) != 1:
            package['status'] = 'ambiguous-manifest' if manifests else 'manifest-missing'
            package['candidates'] = [str(item) for item in manifests]
            issues.append({'package': package_dir.name, 'code': package['status'], 'candidates': package['candidates']})
            continue
        manifest_path = manifests[0]
        package['manifest'] = str(manifest_path)
        package['manifestStamp'] = file_stamp(manifest_path)
        try:
            manifest = read_manifest(manifest_path, allow_unresolved_binary_names=hotfix_directory(package_dir) is not None)
            package.update({key: manifest[key] for key in ('format', 'package', 'build', 'pipeline', 'assetCount')})
            package['status'] = 'indexed'
            package['logicalBundleCount'] = len(manifest['records'])
            pack_state, pack_dirs = {}, {}
            hotfix = hotfix_directory(package_dir)
            roots = ([hotfix / 'BundleFiles', package_dir] if hotfix and manifest_path.parent != package_dir else
                     [package_dir] + ([hotfix / 'BundleFiles'] if hotfix else []))
            by_size, checksums = {}, {}
            unresolved_names = any(r.get('physicalNameSource') == 'unresolved-binary-name' for r in manifest['records'])
            if unresolved_names:
                for root in roots:
                    if root.is_dir():
                        for file in root.iterdir():
                            if file.is_file() and file.suffix.lower() not in ('.bytes', '.json', '.hash', '.version'):
                                by_size.setdefault(file.stat().st_size, []).append(file)
            for pack in manifest['packs']:
                physical = next((safe_child(root, pack['file']) for root in roots if safe_child(root, pack['file']).is_file()), safe_child(package_dir, pack['file']))
                if unresolved_names:
                    matches = []
                    for candidate in by_size.get(pack['size'], []):
                        if candidate not in checksums:
                            crc = 0
                            with candidate.open('rb') as stream:
                                for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                                    crc = zlib.crc32(chunk, crc)
                            checksums[candidate] = crc
                        if checksums[candidate] == pack['crc']:
                            matches.append(candidate)
                    if matches:
                        physical = matches[0]  # roots order prefers installed hotfix content.
                actual = file_stamp(physical) if physical.is_file() else None
                pack_state[pack['file']] = actual
                pack_dirs[pack['file']] = physical
                if actual is None or actual['size'] != pack['size']:
                    issues.append({'package': package_dir.name, 'code': 'pack-missing' if actual is None else 'pack-size-mismatch',
                                   'file': str(physical), 'expectedSize': pack['size'], 'actual': actual})
            for record in manifest['records']:
                physical = pack_dirs[record['file']]
                records.append({**record, 'package': package_dir.name, 'build': manifest['build'],
                                'pipeline': manifest['pipeline'],
                                'manifest': str(manifest_path), 'packageDir': str(physical.parent), 'file': physical.name,
                                'physicalNameSource': 'size-crc32-installed-roots' if unresolved_names else record.get('physicalNameSource', 'manifest-name'),
                                'sourceStamp': pack_state[record['file']]})
        except (ValueError, OSError, UnicodeError) as error:
            package['status'] = 'unsupported-format'
            package['error'] = str(error)
            issues.append({'package': package_dir.name, 'code': 'manifest-decode-failed', 'error': str(error)})
    if not packages:
        issues.append({'code': 'no-client-packages-found', 'input': str(source)})
    if choices - matched_choices:
        issues.append({'code': 'manifest-selection-not-found', 'values': sorted(choices - matched_choices)})
    # 定位二进制只记录头部/路径/大小，不把旧 RVA 或摘要当作新客户端解析条件。
    binaries = []
    roots = [source] if source.is_dir() else [source.parent]
    roots += [source.parent, source.parent.parent]
    seen = set()
    for root in roots:
        for pattern in ('GameAssembly.dll', '*_Data/il2cpp_data/Metadata/global-metadata.dat',
                        'il2cpp_data/Metadata/global-metadata.dat'):
            for candidate in root.glob(pattern):
                if candidate.is_file() and candidate not in seen:
                    seen.add(candidate)
                    with candidate.open('rb') as handle:
                        head = handle.read(16).hex()
                    binaries.append({'path': str(candidate), **file_stamp(candidate), 'headerHex': head})
    return {'schemaVersion': 1, 'kind': 'azpr-client-intake', 'source': str(source),
            'packages': packages, 'records': records, 'issues': issues, 'binaries': binaries,
            'runtimeReady': False, 'status': 'partial' if issues else 'indexed'}


def table_path(logical: str) -> str:
    logical = logical.replace('\\', '/').lower()
    # 无地区白名单；语言保持源路径，例如 chs/cht/ja/ko。
    language = re.search(r'resourceslang[_/]([^_/]+)[_/](?:table|lua[_/]64[_/]lang)[_/](.+?)(?:_lua_bytes|_bytes|\.bytes|\.json)$', logical)
    if language:
        return f'ResourcesLang/{language[1]}/Table/{language[2]}.json'
    table = re.search(r'resourcesassets[_/]config[_/]newtable[_/](.+?)(?:_bytes|\.bytes|\.json)$', logical)
    if table:
        return f'ResourcesAssets/Config/NewTable/{table[1]}.json'
    # 新路径仍可导出，不因旧前缀不匹配而丢弃。
    return f'Unmapped/{logical}.json'


def json_compatible(value):
    if isinstance(value, bytes):
        return {'$bytesBase64': base64.b64encode(value).decode('ascii')}
    if isinstance(value, dict):
        return {str(key): json_compatible(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_compatible(item) for item in value]
    if isinstance(value, int) and not isinstance(value, bool) and abs(value) > 2**53 - 1:
        return str(value)
    return value


def export_unity(data: bytes, output: Path):
    import UnityPy
    messages = io.StringIO()
    with contextlib.redirect_stdout(messages), contextlib.redirect_stderr(messages):
        environment = UnityPy.load(data)
    objects, failures = [], []
    for obj in environment.objects:
        try:
            objects.append({'pathId': str(obj.path_id), 'type': obj.type.name,
                            'serializedFile': str(getattr(obj.assets_file, 'name', '')),
                            'data': json_compatible(obj.read_typetree())})
        except Exception as error:
            failures.append({'pathId': str(obj.path_id), 'type': obj.type.name, 'error': str(error)})
    files = {}
    for obj in environment.objects:
        serialized = obj.assets_file
        name = str(getattr(serialized, 'name', ''))
        if name not in files:
            files[name] = [{'fileId': i + 1, 'path': str(getattr(external, 'path', ''))}
                           for i, external in enumerate(getattr(serialized, 'externals', []))]
    write_json(output, {'kind': 'azpr-unity-raw-objects', 'objects': objects,
                        'externalFiles': files, 'failures': failures, 'runtimeReady': False})
    return {'objects': len(objects), 'objectFailures': failures, 'parserMessages': messages.getvalue()[:2000]}


def configure_unity(profile: dict | None):
    import UnityPy
    from UnityPy.helpers import TypeTreeHelper, ArchiveStorageManager
    # Python reader 避免当前 boost 对中文 aligned string 的读取差异。
    TypeTreeHelper.read_typetree_boost = None
    if profile:
        version = profile.get('fallbackUnityVersion')
        if version:
            if not re.fullmatch(r'\d+\.\d+\.\d+[abfp]\d+', version):
                raise FormatError('invalid fallbackUnityVersion')
            UnityPy.config.FALLBACK_UNITY_VERSION = version
        if profile.get('archiveSignature'):
            ArchiveStorageManager.UNITY3D_SIGNATURE = profile['archiveSignature'].encode('utf-8')
        if profile.get('assetBundleDecryptKey'):
            ArchiveStorageManager.set_assetbundle_decrypt_key(profile['assetBundleDecryptKey'])


def decode_record(record: dict, output: Path, decompiler: Path | None, timeout: int,
                  lua_mode='battle', lua_filter=DEFAULT_LUA_FILTER, java_fallback=None):
    source = safe_child(Path(record['packageDir']), record['file'])
    name = record['logicalPath']
    before_read = file_stamp(source)
    if record.get('sourceStamp') is not None and before_read != record['sourceStamp']:
        raise FormatError('source changed after indexing; use a new snapshot')
    # 独立于物理包名：必须按 manifest offset/size 读逻辑 slice。
    with source.open('rb') as handle:
        handle.seek(record['offset'])
        data = handle.read(record['size'])
    if file_stamp(source) != before_read:
        raise FormatError('source changed while reading; use a new snapshot')
    if len(data) != record['size']:
        raise FormatError('truncated logical bundle')
    if 'sliceCrc32' in record and zlib.crc32(data) != record['sliceCrc32']:
        raise FormatError('catalog physical mapping / logical slice CRC mismatch')
    kind, decoded, key = detect_payload(data)
    result = {'format': kind, 'xorKey': key, 'outputs': [], 'status': 'exported'}
    if kind in ('lrgb', 'json'):
        payload = parse_lrgb(decoded) if kind == 'lrgb' else json.loads(decoded)
        target = safe_child(output / 'Assets', record.get('tableOutput', table_path(name)))
        write_json(target, json_compatible(payload))
        result['outputs'].append(target.relative_to(output).as_posix())
    elif kind in ('lua', 'lua-text'):
        target = safe_child(output / 'Lua', name + ('.luac' if kind == 'lua' else '.lua'))
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(decoded)
        result['outputs'].append(target.relative_to(output).as_posix())
        if kind == 'lua':
            should_decompile = lua_mode == 'all' or (lua_mode == 'battle' and re.search(lua_filter, name, re.I))
            result['decompilation'] = 'deferred-by-scope'
            if not should_decompile:
                return result
            result['decompilation'] = 'failed'
            if decompiler is None:
                result.update(status='partial', error='Lua bytecode preserved; decompiler unavailable')
            else:
                text_path = target.with_suffix('.lua')
                command = [str(decompiler), '-D', 'lua53', '--comment', 'false', '-i', str(target), '-o', str(text_path)]
                # Lua ABI 版本改变时保留字节码，不把不兼容反编译当作文本成功。
                if len(decoded) < 5 or decoded[4] != 0x53:
                    result.update(status='partial', error='unsupported Lua bytecode version')
                else:
                    try:
                        completed = subprocess.run(command, capture_output=True, timeout=timeout, check=False,
                                                   creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
                    except subprocess.TimeoutExpired:
                        completed = None
                    primary_issue = None
                    primary_success = completed is not None and completed.returncode == 0 and text_path.is_file() and text_path.stat().st_size
                    if primary_success:
                        try:
                            primary_issue = lua_decompiler_issue(text_path.read_text(encoding='utf-8'))
                        except UnicodeError:
                            primary_issue = 'Lua decompilation produced invalid UTF-8 text'
                        if primary_issue:
                            diagnostic = safe_child(output / 'Diagnostics/Lua', name + '.unluac-rs.lua')
                            diagnostic.parent.mkdir(parents=True, exist_ok=True)
                            diagnostic.write_bytes(text_path.read_bytes())
                            result['diagnosticOutputs'] = [diagnostic.relative_to(output).as_posix()]
                            text_path.unlink()
                    if primary_success and not primary_issue:
                        result['outputs'].append(text_path.relative_to(output).as_posix())
                        result['decompilation'] = 'decompiled'
                        result['decompiler'] = 'unluac-rs'
                    else:
                        result.update(status='partial', error=primary_issue or ((completed.stderr or completed.stdout).decode('utf-8', errors='replace')[:2000]
                                      if completed is not None else f'Lua decompilation timed out after {timeout}s; bytecode preserved'))
                        if java_fallback:
                            java, jar = java_fallback
                            try:
                                fallback = subprocess.run([str(java), '-jar', str(jar), str(target)], capture_output=True,
                                                          timeout=timeout, check=False,
                                                          creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
                                if fallback.returncode == 0 and fallback.stdout:
                                    # 非 UTF-8 输出不伪装成可消费的 Lua 文本。
                                    fallback_issue = lua_decompiler_issue(fallback.stdout.decode('utf-8'))
                                    if fallback_issue:
                                        diagnostic = safe_child(output / 'Diagnostics/Lua', name + '.java-unluac.lua')
                                        diagnostic.parent.mkdir(parents=True, exist_ok=True)
                                        diagnostic.write_bytes(fallback.stdout)
                                        result.setdefault('diagnosticOutputs', []).append(diagnostic.relative_to(output).as_posix())
                                        result['fallbackError'] = fallback_issue
                                    else:
                                        text_path.write_bytes(fallback.stdout)
                                        result.update(status='exported', decompilation='decompiled', decompiler='java-unluac')
                                        result['outputs'].append(text_path.relative_to(output).as_posix())
                                        result['primaryDecompilerError'] = result.pop('error')
                            except (subprocess.TimeoutExpired, OSError, UnicodeError) as error:
                                result['fallbackError'] = str(error)
    elif kind == 'unity':
        target = safe_child(output / 'Unity', name + '.json')
        try:
            result.update(export_unity(decoded, target))
            result['outputs'].append(target.relative_to(output).as_posix())
            if result['objectFailures'] or not result['objects']:
                result['status'] = 'partial'
        except Exception as error:
            result.update(status='partial', error=f'Unity type tree export failed: {error}')
        if result['status'] == 'partial':
            raw = safe_child(output / 'Unresolved', name + '.bundle')
            raw.parent.mkdir(parents=True, exist_ok=True)
            raw.write_bytes(decoded)
            result['outputs'].append(raw.relative_to(output).as_posix())
    else:
        descriptor = detect_protobuf_descriptor(data)
        if descriptor:
            decoded, fields, key = descriptor
            target = safe_child(output / 'Proto', name + '.json')
            write_json(target, {'kind': 'protobuf-descriptor-wire', 'fields': fields,
                                'businessSemantics': 'unresolved'})
            raw = target.with_suffix('.pb')
            raw.write_bytes(decoded)
            return {'format': 'protobuf-descriptor', 'xorKey': key, 'status': 'exported',
                    'outputs': [target.relative_to(output).as_posix(), raw.relative_to(output).as_posix()]}
        target = safe_child(output / 'Unresolved', name + '.bin')
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        result.update(status='partial', error='unrecognized payload; source bytes preserved', headerHex=data[:32].hex())
        result['outputs'].append(target.relative_to(output).as_posix())
    return result


def run_ingest(source: Path, output: Path, *, client_id: str, manifests=None, resume=False,
               unity=False, battle_filter=DEFAULT_BATTLE_FILTER, jobs=4, decompiler=None, timeout=10, unity_profile=None,
               lua_mode='battle', lua_filter=DEFAULT_LUA_FILTER, java_fallback=None):
    started = time.monotonic()
    ensure_output(source, output, resume)
    inspection = inspect_client(source, manifests)
    if unity:
        try:
            configure_unity(unity_profile)
        except (ImportError, ValueError) as error:
            inspection['issues'].append({'code': 'unity-decoder-unavailable', 'error': str(error)})
    inspection['clientId'] = client_id
    checkpoint = output / 'progress.json'
    previous = read_json(checkpoint) if resume and checkpoint.is_file() else None
    manifest_stamps = [{'manifest': package.get('manifest'), 'stamp': package.get('manifestStamp')}
                       for package in inspection['packages']]
    options = {'unity': unity, 'battleFilter': battle_filter,
               'decompiler': str(decompiler) if decompiler else None,
               'unityProfileId': unity_profile.get('id') if unity_profile else None,
               'luaMode': lua_mode, 'luaFilter': lua_filter}
    if previous and (previous.get('source') != str(source) or previous.get('clientId') != client_id
                     or previous.get('manifests') != manifest_stamps
                     or any(previous.get('options', {}).get(key) != options.get(key)
                            for key in ('unity', 'battleFilter'))):
        raise FormatError('resume source/client/manifest/options changed; use a new output directory')
    if resume and any(output.iterdir()) and previous is None:
        raise FormatError('resume requires progress.json from this intake')
    for directory in ('Assets', 'Lua', 'Unity', 'Unresolved', 'Proto'):
        (output / directory).mkdir(exist_ok=True)
    write_json(output / 'probe.json', inspection)
    write_json(output / 'needed-pack-files.json', [issue for issue in inspection['issues']
               if issue.get('code') in ('pack-missing', 'pack-size-mismatch')])
    pattern = re.compile(battle_filter, re.I)
    def is_raw(record):
        return ('resourcesassets_config_newtablemmap_' in record['logicalPath']
                or 'resourcesassets_config_vstring_' in record['logicalPath']
                or 'raw_nostreaming' in record['package']) or (record.get('pipeline') == 'RawFileBuildPipeline'
                and record['package'] not in ('raw_base_package', 'raw_streaming_package'))
    selected = [record for record in inspection['records'] if is_raw(record)
                or (unity and (pattern.search(record['logicalPath'])
                              or record['logicalPath'].lower().startswith('monoscripts')))]
    if unity:
        dependencies, deferred = select_mechanism_dependencies(inspection['records'], [r for r in selected if not is_raw(r)])
        selected.extend(dependencies)
        write_json(output / 'deferred-unity-dependencies.json', deferred)
    # 发现跨包重名先拒绝冲突，不能覆盖掉一份来源。
    names = Counter(record['logicalPath'].lower() for record in selected)
    table_groups = {}
    for record in selected:
        candidate = table_path(record['logicalPath'])
        table_groups.setdefault(candidate, []).append(record)
    for candidate, group in table_groups.items():
        if len(group) <= 1:
            continue
        tables = []
        for record in group:
            try:
                physical = safe_child(Path(record['packageDir']), record['file'])
                with physical.open('rb') as handle:
                    handle.seek(record['offset'])
                    kind, _, _ = detect_payload(handle.read(record['size']))
                if kind in ('lrgb', 'json'):
                    tables.append(record)
            except (ValueError, OSError):
                pass
        # 同名 Lua 字节码写入 Lua/，不与语言 LRGB 表争用 Assets 路径。
        if len(tables) > 1:
            for record in tables:
                record['tableOutput'] = f"Conflicts/{record['package']}/{record['index']}/{candidate}"
    progress = {'source': str(source), 'clientId': client_id, 'manifests': manifest_stamps,
                'options': options, 'records': {}}
    reused = 0
    pending = []
    for record in selected:
        identity = record['package'] + ':' + record['logicalPath']
        old = (previous or {}).get('records', {}).get(identity)
        if old and any(old.get(key) != record.get(key) for key in ('file', 'offset', 'size')):
            raise FormatError('physical source mapping changed; use a new snapshot')
        if old and old.get('status') == 'exported' and old.get('sourceStamp') != record['sourceStamp']:
            raise FormatError('a previously exported source changed; use a new output directory')
        profile_changed = previous and previous.get('options', {}).get('unityProfileId') != options.get('unityProfileId')
        lua_requested = lua_mode == 'all' or (lua_mode == 'battle' and re.search(lua_filter, record['logicalPath'], re.I))
        lua_needs_decode = old and old.get('format') == 'lua' and old.get('decompilation') != 'decompiled' and lua_requested
        if old and old.get('format') == 'lua' and lua_requested and not lua_needs_decode:
            # Recheck the small cached text, not all source packs or a hash
            # authority chain. Repair older false-success exports on resume.
            for item in old.get('outputs', []):
                if not item.endswith('.lua'):
                    continue
                cached_text = safe_child(output, item)
                if cached_text.is_file():
                    try:
                        lua_needs_decode = bool(lua_decompiler_issue(cached_text.read_text(encoding='utf-8')))
                    except UnicodeError:
                        lua_needs_decode = True
                    if lua_needs_decode:
                        break
        if old and old.get('status') == 'exported' and not lua_needs_decode and not (profile_changed and old.get('format') == 'unity') and old.get('sourceStamp') == record['sourceStamp'] and \
                all(safe_child(output, item).is_file() for item in old.get('outputs', [])):
            progress['records'][identity] = {**old, 'mode': 'reused-file-stat'}
            reused += 1
        else:
            pending.append((identity, record))
    write_json(checkpoint, progress)
    def process(identity, record):
        provenance = {'logicalPath': record['logicalPath'], 'package': record['package'],
                      'manifest': record['manifest'], 'file': record['file'], 'offset': record['offset'],
                      'size': record['size'], 'sourceStamp': record['sourceStamp'], 'mode': 'decoded'}
        try:
            if names[record['logicalPath'].lower()] > 1:
                raise FormatError('duplicate logical path across selected packages')
            return identity, {**provenance, **decode_record(record, output, decompiler, timeout, lua_mode, lua_filter, java_fallback)}
        except Exception as error:
            preserved = []
            try:
                physical = safe_child(Path(record['packageDir']), record['file'])
                raw = safe_child(output / 'Unresolved' / record['package'], record['logicalPath'] + '.bin')
                with physical.open('rb') as handle:
                    handle.seek(record['offset'])
                    data = handle.read(record['size'])
                raw.parent.mkdir(parents=True, exist_ok=True)
                raw.write_bytes(data)
                preserved.append(raw.relative_to(output).as_posix())
            except (ValueError, OSError):
                pass
            return identity, {**provenance, 'status': 'failed', 'error': str(error), 'outputs': preserved}

    # UnityPy 的解析默认串行，Lua/表可并发；避免全量加载模型、纹理与音频。
    raw_jobs = [(identity, record) for identity, record in pending if is_raw(record)]
    unity_jobs = [(identity, record) for identity, record in pending if not is_raw(record)]
    done = reused
    def accept(pair):
        nonlocal done
        identity, result = pair
        progress['records'][identity] = result
        done += 1
        if done % 100 == 0:
            write_json(checkpoint, progress)
            print(f'intake {done}/{len(selected)}', flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=jobs) as pool:
        futures = [pool.submit(process, identity, record) for identity, record in raw_jobs]
        for future in concurrent.futures.as_completed(futures):
            accept(future.result())
    for identity, record in unity_jobs:
        accept(process(identity, record))
    write_json(checkpoint, progress)
    for package in inspection['packages']:
        if not package.get('manifest'):
            continue
        manifest = Path(package['manifest'])
        if not manifest.is_file() or file_stamp(manifest) != package.get('manifestStamp'):
            inspection['issues'].append({'code': 'manifest-changed-during-export', 'manifest': package['manifest']})
    # 输出文件名重复也必须显式记录（例如多种逻辑名称映射到同一张表）。
    outputs = Counter(item for record in progress['records'].values() for item in record.get('outputs', []))
    collisions = [item for item, count in outputs.items() if count > 1]
    (output / 'Assets').mkdir(exist_ok=True)
    catalog = build_catalog(output / 'Assets', client_id)
    write_json(output / 'catalog.json', catalog)
    project_snapshot(output, output / 'projection')
    status_counts = dict(Counter(record['status'] for record in progress['records'].values()))
    failures = [{'identity': identity, **record} for identity, record in progress['records'].items()
                if record['status'] != 'exported']
    report = {'schemaVersion': 1, 'kind': 'azpr-client-intake-report', 'clientId': client_id,
              'status': 'partial' if inspection['issues'] or failures or collisions or catalog['issues'] or not selected else 'complete',
              'runtimeReady': False, 'selected': len(selected), 'reused': reused,
              'counts': status_counts, 'tables': catalog['tableCount'], 'rows': catalog['rowCount'],
              'lua': dict(Counter(record.get('decompilation', 'decompiled' if record.get('format') == 'lua-text' else 'unknown')
                                  for record in progress['records'].values() if record.get('format') in ('lua', 'lua-text'))),
              'luaDecompilers': dict(Counter(record.get('decompiler') for record in progress['records'].values()
                                             if record.get('decompiler'))),
              'unityRequested': unity, 'issues': inspection['issues'], 'outputCollisions': collisions,
              'failures': failures, 'seconds': round(time.monotonic() - started, 3)}
    write_json(output / 'report.json', report)
    return report


def resolve_decompiler(explicit: str | None, extractor: str | None):
    if explicit:
        candidate = Path(explicit).resolve()
        if not candidate.is_file():
            raise FormatError(f'Lua decompiler missing: {candidate}')
        return candidate
    available = shutil.which('unluac-rs')
    if available:
        return Path(available)
    if extractor:
        versioned = list((Path(extractor) / 'tools').glob('unluac-rs-*.exe'))
        if versioned:
            def version(path):
                match = re.search(r'(\d+)\.(\d+)\.(\d+)', path.name)
                return tuple(map(int, match.groups())) if match else (0, 0, 0)
            return max(versioned, key=version).resolve()
        candidate = Path(extractor) / 'tools' / 'unluac-rs.exe'
        if candidate.is_file():
            return candidate.resolve()
    return None


def resolve_java_fallback(extractor: str | None):
    if extractor:
        tools = Path(extractor) / 'tools'
        java, jar = tools / 'jre' / 'bin' / 'java.exe', tools / 'unluac.jar'
        if java.is_file() and jar.is_file():
            return java.resolve(), jar.resolve()
    return None
