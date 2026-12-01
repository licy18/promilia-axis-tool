"""Read the shared AzurConfig v5/v6 object directory with source offsets."""
import struct
import numpy as np
from .formats import FormatError
from .mmap_codec import HEADER_SIZE


class AzurObjects:
    def __init__(self,data,strings):
        self.data,self.strings=data,strings
        self.version=self.read(HEADER_SIZE,'<I')[0]
        if self.version not in (5,6):
            raise FormatError('unsupported AzurConfig version')
        pointer=self.read(HEADER_SIZE+20,'<I')[0]
        count=self.read(pointer,'<I')[0]
        self.check(pointer+4,count*24)
        self.types=[]
        self.by_key={}
        for i in range(count):
            type_id,dictionary=self.read(pointer+4+i*24,'<II')
            name=strings.get(type_id)
            if not isinstance(name,str):raise FormatError('missing config type name')
            size,buckets=self.read(dictionary,'<II')
            keys=dictionary+8+buckets*4
            self.check(dictionary+8,buckets*4)
            packed=np.frombuffer(data,dtype='<u4',count=buckets,offset=dictionary+8-HEADER_SIZE)
            lengths=packed&255
            ends=np.cumsum(lengths,dtype=np.uint64)
            if np.any((packed>>8)!=ends-lengths) or (int(ends[-1]) if buckets else 0)!=size:
                raise FormatError('config hash bucket range mismatch')
            key_count=self.read(keys,'<I')[0]
            values=keys+4+size*12
            self.check(keys+4,size*12)
            value_count=self.read(values,'<I')[0]
            self.check(values+4,size*8)
            if key_count!=size or value_count!=size:
                raise FormatError('config dictionary counts mismatch')
            entries=[]
            for j in range(size):
                local,path=self.read(keys+4+j*12,'<qI')
                address,actual_type=self.read(values+4+j*8,'<II')
                actual_name=strings.get(actual_type)
                if not isinstance(actual_name,str):raise FormatError('config value type name missing')
                self.check(address,1)
                identity=(local,path)
                item={'localId':local,'assetPathId':path,'pointer':address,'typeId':actual_type,
                      'declaredTypeId':type_id,'type':actual_name.split(',')[0].split('.')[-1]}
                old=self.by_key.get(identity)
                if old and (old['pointer'],old['typeId'])!=(address,actual_type):
                    raise FormatError('conflicting config source object')
                self.by_key[identity]=item
                entries.append(item)
            self.types.append({'name':name,'typeId':type_id,'dictionaryPointer':dictionary,'entries':entries})

    def check(self,pointer,size):
        offset=pointer-HEADER_SIZE
        if size<0 or offset<0 or offset+size>len(self.data):
            raise FormatError('AzurConfig pointer exceeds decoded source')
        return offset

    def read(self,pointer,fmt):
        return struct.unpack_from(fmt,self.data,self.check(pointer,struct.calcsize(fmt)))

    def array(self,pointer,fmt):
        if pointer==0:return []
        count=self.read(pointer,'<I')[0]
        stride=struct.calcsize(fmt)
        self.check(pointer+4,count*stride)
        return [self.read(pointer+4+i*stride,fmt) for i in range(count)]

    def identity(self,item):
        return {**item,'localId':str(item['localId']),'assetPath':self.strings.get(item['assetPathId'])}
