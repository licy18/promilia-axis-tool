"""Decode CDPH metadata through the observed native heap/MethodDef paths."""
import argparse,json,logging,struct,sys
from pathlib import Path
from .managed_vm import CdphVm,read_package,root
import dnfile
logging.getLogger('dnfile').setLevel(logging.CRITICAL)

class MetadataData:
    def __init__(self,data):self.data=data;self.warnings=[]
    def get_data(self,rva,size):return bytes(self.data[rva:rva+size])
    def get_offset_from_rva(self,rva):return rva
    def get_string_at_rva(self,rva):return bytes(self.data[rva:]).split(b'\0',1)[0]
    def add_warning(self,message):self.warnings.append(message)

def metadata_streams(data,start,size):
    if start+size>len(data) or data[start:start+4]!=b'BSJB':raise ValueError('CDPH metadata root range/signature invalid')
    version_length=struct.unpack_from('<I',data,start+12)[0]
    cursor=start+16+version_length
    flags,count=struct.unpack_from('<HH',data,cursor);cursor+=4
    if count>8:raise ValueError('Metadata stream count exceeds native current reader')
    streams={}
    for _ in range(count):
        offset,length=struct.unpack_from('<II',data,cursor);end=data.index(0,cursor+8)
        name=bytes(data[cursor+8:end]).decode('ascii');cursor=(end+4)&~3
        if offset+length>size or name in streams:raise ValueError('Metadata stream range/identity invalid')
        streams[name]={'offset':start+offset,'length':length}
    return streams

def decode_chunked(vm,program,key,data,chunk_size=256):
    return vm.decode_chunked(program,key,data,chunk_size)

def decode(path,vm,emit=True):
    package=read_package(path,vm);data=bytearray(package['data'])
    streams=metadata_streams(data,package['metadataOffset'],package['metadataSize'])
    # RawImage subclass 1378ee0 dispatches four heap buffers through native
    # 12e5ed0, with 256-byte chunks. TypeDef rows are separately decoded at
    # 137b150: the native table array starts at c0, TypeDef is f0/f8/fc.
    for name,index in [('#Strings',1),('#Blob',2),('#US',3),('#~',5)]:
        if name not in streams:continue
        field=streams[name];start=field['offset'];end=start+field['length']
        data[start:end]=decode_chunked(vm,package['programs'][index],package['key'],data[start:end])
    raw=MetadataData(data)
    metadata=dnfile.ClrMetaData(raw,package['metadataOffset'],package['metadataSize'],lazy_load=True)
    tables=metadata.streams[b'#~'];type_table=tables.TypeDef
    if type_table.row_size not in [14,16,18,20,22,24] or type_table.rva+type_table.row_size*type_table.num_rows>len(data):
        raise ValueError('CDPH type row range invalid')
    start=type_table.rva;end=start+type_table.row_size*type_table.num_rows
    data[start:end]=decode_chunked(vm,package['programs'][6],package['key'],data[start:end],type_table.row_size)
    raw=MetadataData(data)
    metadata=dnfile.ClrMetaData(raw,package['metadataOffset'],package['metadataSize'],lazy_load=True)
    tables=metadata.streams[b'#~']
    types=[{'namespace':str(row.TypeNamespace),'name':str(row.TypeName)} for row in tables.TypeDef]
    methods=[{'name':str(row.Name),'rva':row.Rva} for row in tables.MethodDef]
    if not types or types[0]['name']!='<Module>' or any(m['rva']>=len(data) for m in methods):
        raise ValueError('CDPH metadata semantic checks failed; header recognition is not a decoded assembly')
    assembly_name=str(tables.Assembly[0].Name)
    if assembly_name.lower()!=path.name.removesuffix('.dll.bytes').lower():raise ValueError('Decoded assembly identity mismatch')
    out=path.with_name(path.name.removesuffix('.dll.bytes')+'.metadata-decoded.cdph.bin')
    out.write_bytes(data)
    report={'assembly':path.name,'status':'metadata-decoded-method-bodies-still-pending','codeExecuted':False,
      'metadataOffset':package['metadataOffset'],'metadataSize':package['metadataSize'],'typeRowSize':type_table.row_size,
      'assemblyName':assembly_name,
      'types':types,'methods':methods,'warnings':raw.warnings,'streams':streams,'output':str(out)}
    path.with_name(path.name.removesuffix('.dll.bytes')+'.metadata-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    if emit:print(json.dumps({'assembly':path.name,'output':str(out),'types':len(types),'methods':len(methods),
      'firstTypes':types[:6],'firstMethods':methods[:6],'warnings':raw.warnings[:5]},ensure_ascii=False),flush=True)
    return report

