import struct
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from client.formats import FormatError
from client.mmap_tables import VStrings,parse_fixed_lrgb,table_index,native_table_directories


def strings():
    return (struct.pack('<I5I',4,40,4124,4144,4152,2)
            +struct.pack('<IIiI',4152,4156,-1,4)+b'hero')


def table(index=7, string_id=1):
    def text(s):
        b=s.encode()
        return bytes([22,len(b)])+b
    comments=text('ID')+text('name')
    types=text('int')+text('string')
    names=text('id')+text('name')
    return (b'LRGB1001'+struct.pack('>6I',2,4,0,len(comments),len(types),len(names))
            +struct.pack('<I',8)+comments+types+names
            +struct.pack('<IIiii',8,4,index,7,string_id))


class MMapTablesTest(unittest.TestCase):
    def test_fixed_rows_and_null_string(self):
        s=VStrings(strings())
        self.assertIsNone(s.get(0))
        self.assertEqual(parse_fixed_lrgb(table(),s)['rows'],[{'id':7,'name':'hero'}])
        self.assertEqual(parse_fixed_lrgb(table(string_id=0),s)['rows'][0]['name'],None)

    def test_bad_row_identity_string_index_and_lengths(self):
        s=VStrings(strings())
        for b in [table(index=8),table(string_id=2),table()[:-1],table()+b'x']:
            with self.assertRaises(FormatError):parse_fixed_lrgb(b,s)
        with self.assertRaises(FormatError):VStrings(strings()[:-1])

    def test_table_container_bounds(self):
        payload=table()
        header=struct.pack('<II',1,4)+b'hero'+struct.pack('<II',4140,0)
        b=header+struct.pack('<I',len(payload))+payload
        self.assertEqual(table_index(b)[0]['name'],'hero')
        with self.assertRaises(FormatError):table_index(b[:-1])

    def test_native_language_directory_and_complete_coverage(self):
        payload=struct.pack('<I',len(table()))+table()
        header_size=43
        header=(struct.pack('<II',1,4)+b'hero'+struct.pack('<II',4120+header_size,1)
                +struct.pack('<I',3)+b'chs'+struct.pack('<II',1,4)+b'hero'
                +struct.pack('<I',4120+header_size+len(payload)))
        self.assertEqual(len(header),header_size)
        data=header+payload+payload
        result=native_table_directories(data)
        self.assertEqual(result['languages']['chs'][0]['name'],'hero')
        for broken in [data+b'x', data[:-1], header+payload]:
            with self.assertRaises(FormatError):native_table_directories(broken)


if __name__ == '__main__':unittest.main()
