"""本地 Unity 对象索引。缓存仅减少重复解析，不证明机制语义。"""
from __future__ import annotations

import json
import sqlite3
import zlib
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

from .formats import FormatError
from .semantic import read_json

INDEX_VERSION = 2


def serialized_name(value):
    return str(value).replace('\\', '/').rstrip('/').rsplit('/', 1)[-1].lower()


def object_key(serialized, path_id):
    return f'{serialized_name(serialized)}:{int(path_id)}'


def pointers(value, path=''):
    if isinstance(value, dict):
        if 'm_FileID' in value and 'm_PathID' in value:
            yield path, value
        else:
            for key, child in value.items():
                yield from pointers(child, f'{path}/{str(key).replace("~", "~0").replace("/", "~1")}')
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from pointers(child, f'{path}/{index}')


def resolve_pointer(serialized, external_files, pointer):
    try:
        pid, fid = int(pointer['m_PathID']), int(pointer['m_FileID'])
    except (TypeError, ValueError, KeyError):
        return None, 'invalid-object-reference'
    if pid == 0:
        return None, None
    if fid == 0:
        return object_key(serialized, pid), None
    external = next((entry for entry in external_files if entry.get('fileId') == fid), None)
    if external is None or not external.get('path'):
        return None, 'external-file-id-missing'
    return object_key(external['path'], pid), None


class SourceGraph:
    @classmethod
    def open_readonly(cls, cache: Path):
        instance = cls.__new__(cls)
        instance.db = sqlite3.connect(cache.resolve().as_uri() + '?mode=ro', uri=True)
        version = instance.db.execute("SELECT value FROM meta WHERE key='version'").fetchone()
        if version != (str(INDEX_VERSION),):
            instance.db.close()
            raise FormatError('unsupported read-only source index version')
        instance.meta = {}
        instance.conflicts = set()
        instance.controls = defaultdict(list)
        instance.elements = defaultdict(list)
        instance.bullets = defaultdict(list)
        instance._load_metadata()
        return instance

    def __init__(self, cache: Path):
        cache.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(cache)
        self.db.executescript('''
            CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT);
            CREATE TABLE IF NOT EXISTS files(path TEXT PRIMARY KEY,size INTEGER,mtime INTEGER,issues TEXT);
            CREATE TABLE IF NOT EXISTS objects(source TEXT,key TEXT,name TEXT,type TEXT,script TEXT,
                control_id INTEGER,element_id INTEGER,bullet_id INTEGER,data BLOB,PRIMARY KEY(source,key));
            CREATE INDEX IF NOT EXISTS object_keys ON objects(key);
            CREATE TABLE IF NOT EXISTS refs(source TEXT,owner TEXT,path TEXT,target TEXT,error TEXT);
            CREATE INDEX IF NOT EXISTS ref_owner ON refs(owner);
            CREATE INDEX IF NOT EXISTS ref_source ON refs(source);
        ''')
        version = self.db.execute("SELECT value FROM meta WHERE key='version'").fetchone()
        if version and version[0] != str(INDEX_VERSION):
            self.db.close()
            raise FormatError('source index version changed; use a new output directory')
        self.db.execute("INSERT OR REPLACE INTO meta VALUES('version',?)", (str(INDEX_VERSION),))
        self.db.commit()
        self.meta = {}
        self.conflicts = set()
        self.controls = defaultdict(list)
        self.elements = defaultdict(list)
        self.bullets = defaultdict(list)

    def close(self):
        self.get.cache_clear()
        self.links.cache_clear()
        self.db.close()

    def index(self, paths):
        paths = sorted({str(path.resolve()) for path in paths})
        old = {row[0]: row[1:] for row in self.db.execute('SELECT path,size,mtime FROM files')}
        changed, removed, reused = [], sorted(set(old) - set(paths)), 0
        for name in removed:
            self._delete(name)
        for index, name in enumerate(paths):
            path = Path(name)
            stamp = path.stat()
            if old.get(name) == (stamp.st_size, stamp.st_mtime_ns):
                reused += 1
                continue
            document = read_json(path)
            if document.get('kind') != 'azpr-unity-raw-objects':
                raise FormatError(f'unsupported Unity export document: {name}')
            objects, references = [], []
            seen = set()
            for obj in document.get('objects', []):
                serialized = obj.get('serializedFile')
                if not serialized or 'pathId' not in obj:
                    raise FormatError(f'object locator missing: {name}')
                key = object_key(serialized, obj['pathId'])
                if key in seen:
                    raise FormatError(f'duplicate object within file: {name} {key}')
                seen.add(key)
                data = obj.get('data') or {}
                externals = document.get('externalFiles', {}).get(serialized, [])
                script, _ = resolve_pointer(serialized, externals, data.get('m_Script', {'m_FileID': 0, 'm_PathID': 0}))
                control = data.get('skillControlData')
                control_id = control.get('skillId') if isinstance(control, dict) else None
                # IDs are candidates until resolved script types confirm the object role.
                element_id = data.get('elementConfigId', data.get('elementId', data.get('id')))
                bullet_id = data.get('bulletId')
                numeric = lambda value: value if isinstance(value, int) and not isinstance(value, bool) else None
                packed = zlib.compress(json.dumps(data, ensure_ascii=True, sort_keys=True, separators=(',', ':')).encode(), 1)
                objects.append((name, key, data.get('m_Name', ''), obj.get('type'), script,
                                numeric(control_id), numeric(element_id), numeric(bullet_id), packed))
                for field, pointer in pointers(data):
                    target, error = resolve_pointer(serialized, externals, pointer)
                    if target or error:
                        references.append((name, key, field, target, error))
            after = path.stat()
            if (stamp.st_size, stamp.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
                raise FormatError(f'export changed while indexing: {name}')
            with self.db:
                self._delete(name)
                self.db.executemany('INSERT INTO objects VALUES(?,?,?,?,?,?,?,?,?)', objects)
                self.db.executemany('INSERT INTO refs VALUES(?,?,?,?,?)', references)
                self.db.execute('INSERT INTO files VALUES(?,?,?,?)', (name, stamp.st_size, stamp.st_mtime_ns,
                                json.dumps(document.get('failures', []), ensure_ascii=True)))
            changed.append(name)
            if (index + 1) % 500 == 0:
                print(f'action index {index + 1}/{len(paths)}', flush=True)
        self.db.commit()
        self.get.cache_clear()
        self.links.cache_clear()
        self._load_metadata()
        return {'files': len(paths), 'parsed': len(changed), 'reused': reused, 'removed': removed,
                'changed': changed, 'objects': len(self.meta), 'conflicts': sorted(self.conflicts),
                'references': self.db.execute('SELECT count(*) FROM refs').fetchone()[0],
                'sourceFailures': [{'source': p, 'failures': json.loads(v)} for p, v in
                                   self.db.execute("SELECT path,issues FROM files WHERE issues!='[]'")]}

    def _delete(self, source):
        for table in ('refs', 'objects'):
            self.db.execute(f'DELETE FROM {table} WHERE source=?', (source,))
        self.db.execute('DELETE FROM files WHERE path=?', (source,))

    def _load_metadata(self):
        self.meta.clear()
        self.conflicts.clear()
        for index in (self.controls, self.elements, self.bullets):
            index.clear()
        for source, key, name, kind, script, control, element, bullet in self.db.execute(
                'SELECT source,key,name,type,script,control_id,element_id,bullet_id FROM objects ORDER BY source'):
            if key in self.meta:
                old = self.meta[key]
                old['sources'].append(source)
                rows = self.db.execute('SELECT data,script FROM objects WHERE key=?', (key,)).fetchall()
                links = [tuple(self.db.execute('SELECT path,target,error FROM refs WHERE owner=? AND source=? ORDER BY path',
                                              (key, s)).fetchall()) for s in old['sources']]
                if any(row != rows[0] for row in rows[1:]) or any(v != links[0] for v in links[1:]):
                    self.conflicts.add(key)
                continue
            self.meta[key] = {'source': source, 'sources': [source], 'key': key, 'name': name,
                              'type': kind, 'script': script}
            for value, index in ((control, self.controls), (element, self.elements), (bullet, self.bullets)):
                if value is not None:
                    index[value].append(key)

    @lru_cache(maxsize=4096)
    def get(self, key):
        if key not in self.meta or key in self.conflicts:
            return None
        data = self.db.execute('SELECT data FROM objects WHERE source=? AND key=?',
                               (self.meta[key]['source'], key)).fetchone()[0]
        return json.loads(zlib.decompress(data))

    @lru_cache(maxsize=8192)
    def links(self, key):
        if key not in self.meta or key in self.conflicts:
            return ()
        return tuple({'path': p, 'target': t, 'error': e} for p, t, e in self.db.execute(
            'SELECT path,target,error FROM refs WHERE source=? AND owner=? ORDER BY rowid',
            (self.meta[key]['source'], key)))

    def reference(self, key, path):
        return next((link['target'] for link in self.links(key) if link['path'] == path), None)

    def script_type(self, key):
        script_key = self.meta.get(key, {}).get('script')
        script = self.get(script_key) if script_key else None
        if not script or self.meta[script_key]['type'] != 'MonoScript':
            return None
        return {'class': script.get('m_ClassName'), 'namespace': script.get('m_Namespace'),
                'assembly': script.get('m_AssemblyName'), 'source': script_key}

    def locator(self, key, pointer=''):
        return {'object': key, 'file': self.meta.get(key, {}).get('source'), 'pointer': pointer}

    def audit(self):
        missing, invalid = Counter(), []
        for owner, field, target, error in self.db.execute('SELECT owner,path,target,error FROM refs'):
            if error:
                invalid.append({'owner': owner, 'path': field, 'error': error})
            elif target not in self.meta:
                missing[target.rsplit(':', 1)[0]] += 1
        return {'missingSerializedFiles': dict(missing), 'invalidReferences': invalid,
                'scriptCount': sum(v['type'] == 'MonoScript' for v in self.meta.values())}
