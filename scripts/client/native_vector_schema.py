"""Recognize the current hidden-return Vector3 getter without crossing RET."""
import re

PRIMITIVE_READERS={'bool':0x6a6ac30,'float':0x6a6d440,'long':0x6a6c9a0,'uint':0x6a6d760}


def object_identity_getter_binding(instructions):
    """Recognize the packed 12-byte UObjectId hidden-return reader."""
    body=[]
    for mnemonic,operands in instructions:
        if mnemonic=='int3':break
        body.append((mnemonic,operands))
        if mnemonic=='ret':break
    if not body or body[-1][0]!='ret':return None
    pattern=[('mov','edx, dword ptr [rdi]'),('xor','r9d, r9d'),
             ('xor','r8d, r8d'),('call','0x33f0880')]
    matches=[i for i in range(len(body)-len(pattern)+1) if body[i:i+len(pattern)]==pattern]
    if len(matches)!=1:return None
    # Require the actual struct copy, not merely a call in unrelated code.
    tail=body[matches[0]+len(pattern):]
    copy=[('movsd','xmm0, qword ptr [rax]'),('mov','eax, dword ptr [rax + 8]'),
          ('movsd','qword ptr [rbx], xmm0'),('mov','dword ptr [rbx + 8], eax')]
    if tail[:4]!=copy:return None
    return {'offset':0,'readerRva':0x33f0880,'sourcePattern':'hidden-return-uobject-id-ret-bounded'}


def primitive_getter_binding(instructions,kind):
    reader=PRIMITIVE_READERS.get(kind)
    if reader is None:return None
    body=[]
    for mnemonic,operands in instructions:
        if mnemonic in ('int3','ret'):break
        body.append((mnemonic,operands))
        if (mnemonic,operands)==('jmp',hex(reader)):break
    if not body or body[-1]!=('jmp',hex(reader)):return None
    loads=[i for i,x in enumerate(body) if x==('mov','ebx, dword ptr [rbx]')]
    copies=[i for i,x in enumerate(body) if x==('mov','ecx, ebx')]
    if len(loads)!=1 or len(copies)!=1 or copies[0]<=loads[0]:return None
    instruction=body[copies[0]-1]
    if instruction[0]!='mov' or not re.fullmatch(r'edx, (?:0x[0-9a-f]+|[0-9]+)',instruction[1]):return None
    offset=int(instruction[1].split(', ')[1],0)
    return {'offset':offset,'readerRva':reader,'sourcePattern':'typed-ebx-primitive-tail'} if 0<=offset<4096 else None


def vector_getter_offset(instructions, reader_rva=0x6a6e7b0):
    body=[]
    for mnemonic,operands in instructions:
        if mnemonic=='int3':break
        body.append((mnemonic,operands))
        if mnemonic=='ret':break
    if not body or body[-1][0]!='ret':return None
    loads=[i for i,x in enumerate(body) if x==('mov','edx, dword ptr [rdi]')]
    if len(loads)!=1:return None
    i=loads[0]
    if i+1>=len(body) or body[i+1]!=('call',hex(reader_rva)):return None
    selectors=[x for x in body[max(0,i-3):i] if x==('xor','r8d, r8d') or
        (x[0]=='mov' and x[1].startswith('r8d, '))]
    if len(selectors)!=1:return None
    try:offset=0 if selectors[0][0]=='xor' else int(selectors[0][1].split(', ')[1],0)
    except ValueError:return None
    return offset if 0<=offset<4096 else None
