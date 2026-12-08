"""当前授权客户端的小程序集集成回归；其他主机无源文件时明确跳过。"""
import json,os,shutil,struct,tempfile,unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[3]
CLIENT=Path(os.environ.get('AZPR_MANAGED_VM_CLIENT','C:/AP/AzurPromilia/AzurPromilia_Game'))
FIXTURE=ROOT/'work/cb3-cn-2451868/hotfix-assemblies/thirdpart.dll.bytes'

@unittest.skipUnless((CLIENT/'GameAssembly.dll').is_file() and FIXTURE.is_file(),'需要本机已提取的当前客户端小程序集')
class ManagedCodeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from client.managed_vm import CdphVm,read_package
        cls.vm=CdphVm(CLIENT/'GameAssembly.dll')
        cls.package=read_package(FIXTURE,cls.vm)

    def test_decoder_is_discovered_from_native_signature(self):
        self.assertGreater(self.vm.descriptor['vmRva'],0)
        self.assertGreater(self.vm.descriptor['tableRva'],self.vm.descriptor['vmRva'])
        self.assertEqual(self.vm.decode(bytes(range(255,-1,-1)),self.package['key'],
          self.package['data'][self.package['trailerOffset']:self.package['trailerOffset']+16]),self.vm.checksum)

    def test_chunk_partition_preserves_last_partial_block(self):
        data=bytes(range(256))*2+bytes(range(43))
        for index in [1,2,3,4,5,6,7]:
            for size in [14,16,256]:
                with self.subTest(program=index,chunk=size):
                    program=self.package['programs'][index];key=self.package['key']
                    expected=b''.join(self.vm.decode(program,key,data[i:i+size]) for i in range(0,len(data),size))
                    self.assertEqual(self.vm.decode_chunked(program,key,data,size),expected)

    def test_key_check_rejects_damaged_data(self):
        from client.managed_vm import read_package
        with tempfile.TemporaryDirectory() as directory:
            data=bytearray(FIXTURE.read_bytes());data[self.package['trailerOffset']]^=1
            path=Path(directory)/FIXTURE.name;path.write_bytes(data)
            with self.assertRaisesRegex(ValueError,'key-check'):read_package(path,self.vm)

    def test_vector_range_rejects_truncated_or_unbounded_input(self):
        from client.managed_vm import read_package
        with tempfile.TemporaryDirectory() as directory:
            data=bytearray(FIXTURE.read_bytes());struct.pack_into('<I',data,0x110,0x7fffffff)
            path=Path(directory)/FIXTURE.name;path.write_bytes(data)
            with self.assertRaisesRegex(ValueError,'program range'):read_package(path,self.vm)

    def test_restored_metadata_cil_and_pe_agree(self):
        from client.managed_metadata import decode
        from client.managed_restore import restore
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/FIXTURE.name;shutil.copyfile(FIXTURE,path)
            shutil.copyfile(FIXTURE.with_name('thirdpart.mv.bytes'),path.with_name('thirdpart.mv.bytes'))
            metadata=decode(path,self.vm,emit=False)
            self.assertEqual(metadata['types'][0],{'namespace':'','name':'<Module>'})
            self.assertEqual(metadata['assemblyName'],'ThirdPart')
            self.assertEqual(len(metadata['types']),25)
            report=restore(path,self.vm,'2451868',emit=False)
            self.assertEqual(report['methodsWithBody'],22)
            self.assertEqual(report['uniqueBodies'],20)
            self.assertEqual(report['validatedTokenOperands'],39)
            self.assertFalse(report['codeExecuted'])
            self.assertFalse(report['runtimeMechanicsBound'])
            self.assertEqual(Path(report['output']).read_bytes()[:2],b'MZ')

if __name__=='__main__':unittest.main()
