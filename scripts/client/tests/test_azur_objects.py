import struct,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from client.azur_objects import AzurObjects
from client.formats import FormatError


class Strings:
    def get(self,key):
        if key not in (1,2):raise FormatError('string id out of bounds')
        return {1:'Azur.Core.MMap.ConfigTest, Assembly-CSharp',2:'asset/path'}[key]


def source(version=5):
    b=bytearray(struct.pack('<I',version)+bytes(20))
    b+=struct.pack('<I',77)
    dictionary=4120+len(b)
    b+=struct.pack('<IIIIqIIII',1,1,1,1,123,2,1,4144,1)
    title=4120+len(b)
    b+=struct.pack('<III',1,1,dictionary)+bytes(16)
    struct.pack_into('<I',b,20,title)
    return b


class AzurObjectsTest(unittest.TestCase):
    def test_directory_identity_and_bounds(self):
        for version in (5,6):
            with self.subTest(version=version):
                g=AzurObjects(source(version),Strings())
                item=g.by_key[(123,2)]
                self.assertEqual(g.identity(item)['assetPath'],'asset/path')
                self.assertEqual(g.read(item['pointer'],'<I'),(77,))
                with self.assertRaises(FormatError):g.read(4119,'<I')
                with self.assertRaises(FormatError):g.array(4144,'<qI')

    def test_corrupt_header_counts_buckets_and_truncation(self):
        for offset,value in [(0,7),(28,2),(36,2),(40,2),(64,0xffffffff)]:
            b=source();struct.pack_into('<I',b,offset,value)
            with self.assertRaises(FormatError):AzurObjects(b,Strings())
        with self.assertRaises(FormatError):AzurObjects(source()[:-1],Strings())


if __name__ == '__main__':unittest.main()
