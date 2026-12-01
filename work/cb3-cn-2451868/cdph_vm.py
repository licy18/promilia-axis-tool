"""Historical entry, implemented by the shared managed-code decoder."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts'))
from client.managed_vm import CdphVm,read_package,root
if __name__=='__main__':
    vm=CdphVm()
    for path in sorted((root/'work/cb3-cn-2451868/hotfix-assemblies').glob('*.dll.bytes')):
        package=read_package(path,vm)
        print({'assembly':path.name,'keyCheck':True,'metadataOffset':package['metadataOffset'],'metadataSize':package['metadataSize']})
