"""Supplement CN Vector3 getter offsets while preserving prior schema fields."""
import argparse,json
from pathlib import Path
import capstone,pefile
from client.native_vector_schema import vector_getter_offset,primitive_getter_binding,object_identity_getter_binding


def supplement(schema,binary):
    pe=pefile.PE(str(binary),fast_load=True)
    decoder=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
    changes=[]
    for name,fields in schema['types'].items():
        for key,field in fields.items():
            if field['type'] not in ('Vector3','MyVector3','UObjectId','bool','float','long','uint') or 'unresolved' not in field:continue
            rva=field['getterRva']
            instructions=[(i.mnemonic,i.op_str) for i in decoder.disasm(pe.get_data(rva,512),rva)]
            if field['type']=='UObjectId':
                binding=object_identity_getter_binding(instructions)
                if binding:
                    field.pop('unresolved');field.update(binding);changes.append({'type':name,'field':key,**field})
                continue
            if field['type'] not in ('Vector3','MyVector3'):
                binding=primitive_getter_binding(instructions,field['type'])
                if binding:
                    field.pop('unresolved');field.update(binding);changes.append({'type':name,'field':key,**field})
                continue
            reader=0x6a6d0a0 if field['type']=='MyVector3' else 0x6a6e7b0
            offset=vector_getter_offset(instructions,reader)
            if offset is None:continue
            field.pop('unresolved');field.update(offset=offset,readerRva=reader,sourcePattern='hidden-return-vector3-ret-bounded' if field['type']=='Vector3' else 'hidden-return-myvector3-ret-bounded')
            changes.append({'type':name,'field':key,**field})
    schema['retBoundedVectorSupplements']=[c for c in changes if c['sourcePattern']=='hidden-return-vector3-ret-bounded']
    schema['retBoundedFixedVectorSupplements']=[c for c in changes if c['sourcePattern']=='hidden-return-myvector3-ret-bounded']
    schema['typedPrimitiveSupplements']=[c for c in changes if c['sourcePattern']=='typed-ebx-primitive-tail']
    schema['retBoundedIdentitySupplements']=[c for c in changes if c['sourcePattern']=='hidden-return-uobject-id-ret-bounded']
    return schema


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--schema',type=Path,required=True)
    p.add_argument('--binary',type=Path,default=Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll'))
    p.add_argument('--out',type=Path,required=True);a=p.parse_args()
    if a.schema.resolve()==a.out.resolve():raise ValueError('preserve input schema')
    doc=supplement(json.loads(a.schema.read_text(encoding='utf8')),a.binary)
    a.out.write_text(json.dumps(doc,indent=2),encoding='utf8')
    print({'vectors':len(doc['retBoundedVectorSupplements']),'fixedVectors':len(doc['retBoundedFixedVectorSupplements']),'identities':len(doc['retBoundedIdentitySupplements']),'primitives':len(doc['typedPrimitiveSupplements'])})
