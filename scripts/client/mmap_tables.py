"""Bounded CN fixed-row LRGB and VString readers; no combat defaults."""
import math
import struct
from functools import lru_cache
from .formats import FormatError, Reader, compact_string
from .mmap_codec import HEADER_SIZE


class VStrings:
    def __init__(self, data):
        self.data = data
        r = Reader(data)
        hash_bytes = r.unpack('<I')[0]
        r.take(hash_bytes-r.pos)
        total, start, offsets, strings, self.count = r.unpack('<5I')
        if (start != hash_bytes+HEADER_SIZE or offsets != start+20 or
                strings != offsets+self.count*4 or hash_bytes+total != len(data)):
            raise FormatError('VString section boundaries mismatch')
        self.offsets = offsets-HEADER_SIZE
        self.strings = strings-HEADER_SIZE
        if self.strings > len(data):
            raise FormatError('VString index exceeds source')

    @lru_cache(maxsize=100000)
    def get(self, key):
        if not 0 <= key < self.count:
            raise FormatError(f'VString id out of bounds: {key}')
        offset = struct.unpack_from('<I',self.data,self.offsets+key*4)[0]-HEADER_SIZE
        if not self.strings <= offset <= len(self.data)-4:
            raise FormatError('VString offset out of bounds')
        length = struct.unpack_from('<i',self.data,offset)[0]
        if length == -1:
            return None
        if length < 0 or offset+4+length > len(self.data):
            raise FormatError('VString length out of bounds')
        return self.data[offset+4:offset+4+length].decode('utf8')


def native_table_directories(data):
    r = Reader(data)
    def directory():
        entries = []
        for _ in range(r.count(8)):
            name = r.take(r.count()).decode('utf8')
            offset = r.unpack('<I')[0]-HEADER_SIZE
            entries.append({'name':name,'offset':offset})
        if len({x['name'] for x in entries}) != len(entries):
            raise FormatError('duplicate mmap table name')
        return entries
    config = directory()
    languages = {}
    for _ in range(r.count(8)):
        language = r.take(r.count()).decode('utf8')
        if not language.isascii() or not language.isalpha() or language in languages:
            raise FormatError('invalid or duplicate mmap language')
        languages[language] = directory()
    entries = config + [entry for group in languages.values() for entry in group]
    spans = []
    for entry in entries:
        offset = entry['offset']
        if not r.pos <= offset <= len(data)-4:
            raise FormatError('mmap table offset out of bounds')
        size = struct.unpack_from('<I',data,offset)[0]
        if offset+4+size > len(data):
            raise FormatError('mmap table length out of bounds')
        entry['length'] = size
        spans.append((offset,offset+4+size))
    spans.sort()
    expected = r.pos
    for start,end in spans:
        if start != expected:
            raise FormatError('mmap payload gap or overlap')
        expected = end
    if expected != len(data):
        raise FormatError('unconsumed mmap payload bytes')
    return {'config':config, 'languages':languages}


def table_index(data):
    return native_table_directories(data)['config']


def parse_fixed_lrgb(data, strings):
    r = Reader(data)
    if r.take(8) != b'LRGB1001':
        raise FormatError('unsupported fixed LRGB magic')
    count, declared_count, digest_len, comments_len, types_len, names_len = r.unpack('>6I')
    data_len = r.unpack('<I')[0]
    r.take(digest_len)
    columns = []
    for length in [comments_len,types_len,names_len]:
        section = Reader(r.take(length))
        values = []
        while section.pos < len(section.data):
            values.append(compact_string(section))
        if len(values) != count:
            raise FormatError('fixed LRGB columns mismatch')
        columns.append(values)
    comments,types,names = columns
    if len(set(names)) != count:
        raise FormatError('duplicate fixed LRGB field')
    formats = {'int':'i','long':'q','int64':'q','float':'f','bool':'i','string':'I','langstring':'I'}
    if any(t not in formats for t in types):
        raise FormatError('unsupported fixed LRGB type')
    layout = struct.Struct('<'+''.join(formats[t] for t in types))
    stride,index_len = r.unpack('<II')
    index_data = r.take(index_len)
    body = r.take(data_len)
    r.end()
    if stride == 0:
        if index_len or data_len:
            raise FormatError('nonempty zero-stride table')
        rows = []
    else:
        if stride != layout.size or data_len % stride:
            raise FormatError('fixed LRGB row stride mismatch')
        row_count = data_len//stride
        if not types or types[0] not in ('int','long','int64','string','langstring'):
            raise FormatError('unsupported table primary index type')
        key_format = '<'+formats[types[0]]
        if index_len != row_count*struct.calcsize(key_format):
            raise FormatError('fixed LRGB primary index length mismatch')
        keys = [v[0] for v in struct.iter_unpack(key_format,index_data)]
        rows = []
        for index,values in enumerate(layout.iter_unpack(body)):
            if values[0] != keys[index]:
                raise FormatError('fixed LRGB primary key mismatch')
            row = {}
            for name,kind,value in zip(names,types,values):
                if kind in ('string','langstring'):
                    value = strings.get(value)
                elif kind == 'bool':
                    if value not in (0,1):
                        raise FormatError('invalid fixed LRGB bool')
                    value = bool(value)
                elif kind == 'float' and not math.isfinite(value):
                    raise FormatError('non-finite fixed LRGB value')
                elif kind in ('long','int64') and abs(value)>2**53-1:
                    value = str(value)
                row[name] = value
            rows.append(row)
    return {'fields':[dict(name=n,type=t,comment=c) for n,t,c in zip(names,types,comments)],
            'rowCount':len(rows),'rows':rows,'sourceFormat':'lrgb-mmap-fixed',
            'declaredCount':declared_count}
