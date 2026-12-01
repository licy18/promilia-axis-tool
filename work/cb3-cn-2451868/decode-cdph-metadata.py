"""Historical current-snapshot entry; shared decoder is under scripts/client."""
import argparse,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts'))
from client.managed_metadata import MetadataData,metadata_streams,decode_chunked,decode
from client.managed_vm import CdphVm,root
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--assembly',default='thirdpart');args=parser.parse_args()
    vm=CdphVm();directory=root/'work/cb3-cn-2451868/hotfix-assemblies'
    paths=sorted(directory.glob('*.dll.bytes')) if args.assembly=='all' else [directory/(args.assembly+'.dll.bytes')]
    for path in paths:decode(path,vm)
