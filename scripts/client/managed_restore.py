"""Restore current CDPH CIL into a PE container for static inspection only."""
import argparse,json,logging,struct
from pathlib import Path
from .managed_vm import CdphVm,read_package,root
import dnfile
from dncil.cil.body.reader import read_method_body_from_bytes
from dncil.clr.token import Token
from . import managed_metadata as metadata_module

def compressed(data,offset):
    value=data[offset]
    if value<0x80:return value,1
    if value<0xc0:return ((value&0x3f)<<8)|data[offset+1],2
    if value<0xe0:return ((value&0x1f)<<24)|(data[offset+1]<<16)|(data[offset+2]<<8)|data[offset+3],4
    raise ValueError('Invalid CLI compressed length')

def inspection_pe(data,metadata_offset,metadata_size):
    # CDPH's current section maps use RVA == file offset. Rebuild only the PE
    # envelope in the 0..0x490 reserved area, preserving all CLR tokens/RVAs.
    result=bytearray(data);result[:0x490]=bytes(0x490)
    result[:2]=b'MZ';struct.pack_into('<I',result,0x3c,0x80)
    result[0x80:0x84]=b'PE\0\0'
    struct.pack_into('<HHIIIHH',result,0x84,0x14c,1,0,0,0,0xe0,0x2102)
    optional=0x98
    struct.pack_into('<H',result,optional,0x10b)
    struct.pack_into('<I',result,optional+20,0x490)
    struct.pack_into('<I',result,optional+28,0x400000)
    struct.pack_into('<II',result,optional+32,0x1000,0x200)
    struct.pack_into('<HH',result,optional+40,4,0)
    struct.pack_into('<HH',result,optional+48,4,0)
    aligned=(len(result)+0x1ff)&~0x1ff
    struct.pack_into('<II',result,optional+56,(aligned+0xfff)&~0xfff,0x400)
    struct.pack_into('<HH',result,optional+68,3,0x8540)
    struct.pack_into('<IIII',result,optional+72,0x100000,0x1000,0x100000,0x1000)
    struct.pack_into('<I',result,optional+92,16)
    struct.pack_into('<II',result,optional+96+14*8,0x400,72)
    section=optional+0xe0
    result[section:section+8]=b'.text\0\0\0'
    struct.pack_into('<IIII',result,section+8,len(result),0,aligned,0)
    struct.pack_into('<I',result,section+36,0x60000020)
    struct.pack_into('<IHHIIII',result,0x400,72,2,5,metadata_offset,metadata_size,1,0)
    result.extend(bytes(aligned-len(result)))
    return result

def restore(path,vm,data_build=None,emit=True):
    package=read_package(path,vm)
    source=path.with_name(path.name.removesuffix('.dll.bytes')+'.metadata-decoded.cdph.bin')
    data=bytearray(source.read_bytes())
    metadata=dnfile.ClrMetaData(metadata_module.MetadataData(data),package['metadataOffset'],package['metadataSize'],lazy_load=True)
    tables=metadata.streams[b'#~'];name=str(tables.Assembly[0].Name)
    if name.lower()!=path.name.removesuffix('.dll.bytes').lower():raise ValueError('Metadata/assembly identity mismatch')
    type_count=struct.unpack_from('<I',path.with_name(path.name.removesuffix('.dll.bytes')+'.mv.bytes').read_bytes(),12)[0]
    if type_count!=tables.TypeDef.num_rows:raise ValueError('CPMV type count differs from restored metadata')
    # All observed current CDPH maps are identity maps and leave a reserved PE
    # envelope. Refuse a new layout until its source mapping is implemented.
    count=package['sectionCount'];cursor=package['trailerOffset']+0x20
    sections=[struct.unpack_from('<4I',data,cursor+index*16) for index in range(count)]
    if count!=1 or sections[0][0]!=0x490 or sections[0][2]!=0x490 or sections[0][1]!=sections[0][3]:
        raise ValueError('New CDPH section mapping requires inspection before PE export')
    methods=list(tables.MethodDef)
    rvas=sorted({method.Rva for method in methods if method.Rva})
    boundaries=dict(zip(rvas,rvas[1:]+[package['metadataOffset']]))
    bodies={};strings=set();token_count=0
    for rva in rvas:
        first=data[rva]
        if first&3==2:header_size=1;code_size=first>>2
        elif first&3==3:
            flags=struct.unpack_from('<H',data,rva)[0];header_size=(flags>>12)*4
            code_size=struct.unpack_from('<I',data,rva+4)[0]
            if header_size<12 or header_size>60:raise ValueError(f'Invalid fat CIL header at {rva:x}')
        else:raise ValueError(f'Unknown CIL body header at {rva:x}')
        start=rva+header_size;end=start+code_size
        if end>boundaries[rva] or end>len(data):raise ValueError(f'CIL body range overlaps another source body at {rva:x}')
        data[start:end]=vm.decode_chunked(package['programs'][7],package['key'],data[start:end],16)
        body=read_method_body_from_bytes(bytes(data[rva:boundaries[rva]]))
        if body.code_size!=code_size or body.header_size!=header_size:raise ValueError('CIL parser disagrees with source header')
        for instruction in body.instructions:
            if not isinstance(instruction.operand,Token):continue
            token=instruction.operand;token_count+=1
            if token.table==0x70:strings.add(token.rid)
            elif token.table not in tables.tables or not 1<=token.rid<=tables.tables[token.table].num_rows:
                raise ValueError(f'CIL token out of metadata range: {token.value:x} at {rva:x}')
        bodies[rva]={'rva':rva,'headerSize':header_size,'codeSize':code_size,'size':body.size,'instructionCount':len(body.instructions),
          'exceptionHandlers':len(body.exception_handlers)}
    streams=metadata_module.metadata_streams(data,package['metadataOffset'],package['metadataSize'])
    decoded_ranges=[]
    if strings and '#US' not in streams:raise ValueError('CIL uses strings without a source heap')
    if '#US' in streams:
        field=streams['#US'];base=field['offset'];original=bytes(data[base:base+field['length']]);written={}
        for offset in sorted(strings):
            if offset>=len(original):raise ValueError('CIL user string offset outside heap')
            size,prefix=compressed(original,offset);start=offset+prefix;end=start+size
            if end>len(original):raise ValueError('CIL user string length outside heap')
            if not size:continue
            value=vm.decode_chunked(package['programs'][4],package['key'],original[start:end],16)
            if len(value)%2!=1 or value[-1] not in [0,1]:raise ValueError('Decoded user string kind/UTF16 size invalid')
            value[:-1].decode('utf-16le',errors='surrogatepass')
            for index,byte in enumerate(value,start):
                if index in written and written[index]!=byte:raise ValueError('Overlapping protected strings require relocation')
                written[index]=byte
            data[base+start:base+end]=value;decoded_ranges.append({'offset':offset,'length':size})
    # Fresh heap/table objects must read the final bytes, never cached ciphertext.
    inspection=inspection_pe(data,package['metadataOffset'],package['metadataSize'])
    pe=dnfile.dnPE(data=bytes(inspection),clr_lazy_load=True)
    if pe.net is None or pe.net.mdtables.TypeDef.num_rows!=type_count or str(pe.net.mdtables.Assembly[0].Name)!=name:
        raise ValueError('Independent PE/CLR parser did not accept restored image')
    out=path.parent/'inspection';out.mkdir(exist_ok=True)
    dll=out/(name+'.dll');dll.write_bytes(inspection)
    report={'status':'restored-for-static-inspection','assemblyName':name,'dataBuild':data_build,'codeExecuted':False,
      'source':str(path),'metadataSource':str(source),'output':str(dll),'syntheticPeEnvelope':True,
      'types':type_count,'methods':len(methods),'methodsWithBody':sum(bool(m.Rva) for m in methods),
      'uniqueBodies':len(bodies),'codeBytes':sum(b['codeSize'] for b in bodies.values()),'validatedTokenOperands':token_count,
      'restoredUserStrings':len(decoded_ranges),'bodyValidation':'all nonzero-RVA methods; CIL instructions and metadata token bounds',
      'nativeSources':{key:hex(value) for key,value in vm.descriptor.items()},
      'formatProfile':'CDPH v1; heap chunks256, TypeDef row transform, CIL/string chunks16',
      'runtimeMechanicsBound':False,'liveLoaderParityVerified':False,'bodies':list(bodies.values())}
    (out/(name+'.restore-report.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    if emit:print(json.dumps({key:value for key,value in report.items() if key!='bodies'},ensure_ascii=False),flush=True)
    return report

