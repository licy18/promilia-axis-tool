"""Exact CLR symbol references from restored current IL; not a text-name authority guess."""
import argparse,bisect,json,sys
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'work/tools/managed-il'))
import dnfile
from dncil.cil.body.reader import read_method_body_from_bytes
from dncil.clr.token import Token

parser=argparse.ArgumentParser()
parser.add_argument('--owner',required=True);parser.add_argument('--field');parser.add_argument('--method')
parser.add_argument('--out',required=True);args=parser.parse_args()
if bool(args.field)==bool(args.method):raise ValueError('Choose exactly one field or method')
directory=root/'work/cb3-cn-2451868/hotfix-assemblies/inspection'
path=directory/'Assembly-CSharp.dll';data=path.read_bytes()
pe=dnfile.dnPE(data=data,clr_lazy_load=True);tables=pe.net.mdtables
types=list(tables.TypeDef);parents={r.NestedClass.row_index:r.EnclosingClass.row_index for r in tables.NestedClass}
type_names={}
def type_name(index):
    if index not in type_names:
        row=types[index-1];name=str(row.TypeName);namespace=str(row.TypeNamespace)
        type_names[index]=type_name(parents[index])+'+'+name if index in parents else (namespace+'.' if namespace else '')+name
    return type_names[index]

field_symbols={};method_symbols={};method_owners={};targets=[]
for index,row in enumerate(types,1):
    owner=type_name(index)
    for ref in row.FieldList:
        name=str(ref.row.Name);token=0x04000000|ref.row_index
        field_symbols[token]=owner+'::'+name
        if args.field and owner==args.owner and name==args.field:targets.append(token)
    for ref in row.MethodList:
        name=str(ref.row.Name);token=0x06000000|ref.row_index
        method_symbols[token]=owner+'::'+name
        if ref.row.Rva:method_owners.setdefault(ref.row.Rva,[]).append({'token':hex(token),'symbol':method_symbols[token]})
        if args.method and owner==args.owner and name==args.method:targets.append(token)
if not targets:raise ValueError('Exact current CLR symbol not found')
restore=json.loads((directory/'Assembly-CSharp.restore-report.json').read_text(encoding='utf-8'))
bodies={b['rva']:b for b in restore['bodies']};rvas=sorted(bodies)
def symbol(token):
    if token.value in field_symbols:return field_symbols[token.value]
    if token.value in method_symbols:return method_symbols[token.value]
    if token.table==0x0a:
        row=tables.MemberRef.rows[token.rid-1]
        return str(row.Class.row.TypeNamespace)+'.'+str(row.Class.row.TypeName)+'::'+str(row.Name) if hasattr(row.Class.row,'TypeName') else str(row.Name)
    if token.table==0x70:return repr(pe.net.user_strings.get(token.rid).value)
    return str(token)

records=[];used=set();opcodes=[b'\x7d',b'\x80'] if args.field else [b'\x28',b'\x6f',b'\xfe\x06',b'\xfe\x07']
for target in targets:
    for opcode in opcodes:
        needle=opcode+target.to_bytes(4,'little');position=0
        while (position:=data.find(needle,position))>=0:
            at=position;position+=1;index=bisect.bisect_right(rvas,at)-1
            if index<0:continue
            rva=rvas[index];body=bodies[rva]
            if not rva+body['headerSize']<=at<rva+body['headerSize']+body['codeSize'] or at in used:continue
            decoded=read_method_body_from_bytes(data[rva:rva+body['size']])
            matches=[i for i,instruction in enumerate(decoded.instructions) if instruction.offset+rva==at and
              isinstance(instruction.operand,Token) and instruction.operand.value==target]
            if not matches:continue
            used.add(at);n=matches[0]
            context=[{'offset':hex(i.offset-body['headerSize']),'opcode':i.mnemonic,
               'operand':symbol(i.operand) if isinstance(i.operand,Token) else str(i.operand) if i.operand is not None else None}
              for i in decoded.instructions[max(0,n-8):n+5]]
            records.append({'sourceRva':hex(rva),'referenceRva':hex(at),'owners':method_owners[rva],
              'targetToken':hex(target),'target':field_symbols.get(target) or method_symbols[target],'context':context})
out=Path(args.out).resolve()
if not out.is_relative_to(root):raise ValueError('Reference output escapes workspace')
out.write_text(json.dumps({'source':str(path),'dataBuild':'2451868','targets':[hex(t) for t in targets],
  'referenceKind':'field-write' if args.field else 'direct-method-reference','records':records,
  'scope':'exact MethodDef/Field tokens in validated CIL; reflection, external assemblies and Lua need separate checks'},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'output':str(out),'matches':len(records),'records':records},ensure_ascii=False))
