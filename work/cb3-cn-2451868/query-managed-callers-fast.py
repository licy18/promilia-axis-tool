"""Find exact MethodDef calls or FieldDef access in restored current CIL."""
import argparse,bisect,json,sys,time
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'work/tools/managed-il'))
import dnfile
from dncil.cil.body.reader import read_method_body_from_bytes
from dncil.clr.token import Token

parser=argparse.ArgumentParser();parser.add_argument('--owner',required=True)
selection=parser.add_mutually_exclusive_group(required=True);selection.add_argument('--method');selection.add_argument('--field')
parser.add_argument('--out',required=True);parser.add_argument('--inspection-dir',type=Path);args=parser.parse_args();started=time.perf_counter()
directory=args.inspection_dir.resolve() if args.inspection_dir else root/'work/cb3-cn-2451868/managed-code/inspection';dll=directory/'Assembly-CSharp.dll'
data=dll.read_bytes();pe=dnfile.dnPE(data=data,clr_lazy_load=True);tables=pe.net.mdtables
catalog=json.loads((directory.parent/'assembly-csharp.metadata-report.json').read_text(encoding='utf-8'))
restore=json.loads((directory/'Assembly-CSharp.restore-report.json').read_text(encoding='utf-8'))
types=catalog['types'];methods=catalog['methods'];starts=[r.struct.MethodList_Index for r in tables.TypeDef.rows]
if len(types)!=len(starts) or len(methods)!=tables.MethodDef.num_rows:raise ValueError('Validated metadata index and image differ')
owners=[i for i,t in enumerate(types) if (t['namespace']+'.' if t['namespace'] else '')+t['name']==args.owner]
if len(owners)!=1:raise ValueError('Exact current top-level owner missing or ambiguous')
owner=owners[0];begin=starts[owner];end=starts[owner+1] if owner+1<len(starts) else len(methods)+1
if args.field:
    field_starts=[r.struct.FieldList_Index for r in tables.TypeDef.rows]
    field_begin=field_starts[owner];field_end=field_starts[owner+1] if owner+1<len(field_starts) else tables.Field.num_rows+1
    tokens={0x04000000|i for i in range(field_begin,field_end) if str(tables.Field.rows[i-1].Name)==args.field}
else:
    tokens={0x06000000|i for i in range(begin,end) if methods[i-1]['name']==args.method}
if not tokens:raise ValueError('Exact current symbol missing')
bodies={r['rva']:r for r in restore['bodies']};rvas=sorted(bodies);method_ids={}
for index,row in enumerate(methods,1):
    if row['rva']:method_ids.setdefault(row['rva'],[]).append(index)
def method_name(index):
    owner=bisect.bisect_right(starts,index)-1;t=types[owner]
    return (t['namespace']+'.' if t['namespace'] else '')+t['name']+'::'+methods[index-1]['name']
def token_name(token):
    if token.table==6:return method_name(token.rid)
    if token.table==4:
        if token.value in tokens:return args.owner+'::'+args.field
        return 'FieldDef::'+str(tables.Field.rows[token.rid-1].Name)
    if token.table==0x70:return repr(pe.net.user_strings.get(token.rid).value)
    return str(token)
records=[];seen=set()
opcodes=[b'\x7b',b'\x7c',b'\x7d',b'\x7e',b'\x7f',b'\x80'] if args.field else [b'\x28',b'\x6f',b'\xfe\x06',b'\xfe\x07']
for token in tokens:
    for opcode in opcodes:
        needle=opcode+token.to_bytes(4,'little');position=0
        while (position:=data.find(needle,position))>=0:
            at=position;position+=1;index=bisect.bisect_right(rvas,at)-1
            if index<0 or at in seen:continue
            rva=rvas[index];body=bodies[rva]
            if not rva+body['headerSize']<=at<rva+body['headerSize']+body['codeSize']:continue
            decoded=read_method_body_from_bytes(data[rva:rva+body['size']])
            found=[n for n,i in enumerate(decoded.instructions) if i.offset+rva==at and isinstance(i.operand,Token) and i.operand.value==token]
            if not found:continue
            seen.add(at);n=found[0]
            records.append({'sourceRva':rva,'owners':[method_name(i) for i in method_ids[rva]],
              **({'opcode':decoded.instructions[n].mnemonic,'access':'write' if decoded.instructions[n].mnemonic in ('stfld','stsfld') else
                  'address' if decoded.instructions[n].mnemonic in ('ldflda','ldsflda') else 'read'} if args.field else {}),
              'context':[{'offset':i.offset-body['headerSize'],'opcode':i.mnemonic,
                'operand':token_name(i.operand) if isinstance(i.operand,Token) else str(i.operand) if i.operand is not None else None}
                for i in decoded.instructions[max(0,n-7):n+8]]})
report={'target':args.owner+'::'+(args.field or args.method),'tokens':[hex(t) for t in tokens],'source':str(dll),'dataBuild':restore['dataBuild'],
  'referenceKind':'field-access' if args.field else 'direct-method-call','codeExecuted':False,
  'elapsedSeconds':time.perf_counter()-started,'records':records,'scope':
  'exact FieldDef access in current Assembly-CSharp CIL; reads are not necessarily mutation; external MemberRefs, Lua/reflection/native code require separate checks' if args.field else
  'exact direct MethodDef references in validated current CIL'}
out=Path(args.out).resolve()
if not out.is_relative_to(root):raise ValueError('Output escapes workspace')
out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(report,ensure_ascii=False))
