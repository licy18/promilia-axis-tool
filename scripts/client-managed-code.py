#!/usr/bin/env python3
"""从独立客户端probe提取并恢复CDPH v1热更代码，供静态解析；不执行游戏程序集。"""
import argparse,json,os,re,shutil,subprocess,sys,time,zlib
from pathlib import Path
sys.dont_write_bytecode=True
repo=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(repo/'work/tools/managed-il'))

def read_json(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))

def write_report(path,report):
    path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--probe',type=Path,required=True,help='client:probe生成的probe.json')
    parser.add_argument('--out',type=Path,required=True,help='独立输出目录，不得位于客户端内')
    parser.add_argument('--binary',type=Path,help='同一客户端GameAssembly.dll，默认从probe来源推导')
    parser.add_argument('--assembly',action='append',help='可选程序集名；默认提取probe中的全部热更程序集')
    parser.add_argument('--metadata-only',action='store_true')
    parser.add_argument('--decompile-type',action='append',default=[],help='可选顶层完整类型名，用本机ILSpy导出C#')
    parser.add_argument('--ilspy',type=Path)
    args=parser.parse_args()
    try:
        from client.managed_vm import CdphVm
        from client.managed_metadata import decode
        from client.managed_restore import restore
    except ImportError as error:
        raise RuntimeError('缺少只读解析依赖。运行：python -m pip install --target work/tools/managed-il -r scripts/client/requirements-managed-code.txt') from error
    started=time.perf_counter();probe=read_json(args.probe)
    source=Path(probe['source']).resolve();out=args.out.resolve()
    client_root=source.parent if source.name.endswith('_Data') else source
    if out.is_relative_to(source) or out.is_relative_to(client_root):raise ValueError('输出目录不得位于客户端内')
    binary=args.binary or source.parent/'GameAssembly.dll'
    if not binary.is_file():raise ValueError('缺少同源GameAssembly.dll，请用--binary明确指定')
    out.mkdir(parents=True,exist_ok=True)
    report={'kind':'azpr-managed-code-intake','source':str(source),'probe':str(args.probe.resolve()),'binary':str(binary.resolve()),
      'status':'partial','codeExecuted':False,'runtimeReady':False,'records':[],'decompiledTypes':[],'issues':[]}
    report_path=out/'report.json';write_report(report_path,report)
    try:
        pattern=re.compile(r'rd_assets_resourcesassets_coderes_hybridclr_hotfixdlls_([a-z0-9-]+)_(dll|mv)_bytes')
        selected=[];requested={name.casefold().removesuffix('.dll') for name in args.assembly or []}
        for record in probe['records']:
            match=pattern.fullmatch(record['logicalPath'])
            if match and (not requested or match[1].casefold() in requested):selected.append((record,match[1],match[2]))
        if not selected:raise ValueError('probe中未发现所选CDPH热更程序集；保持原始输出并检查当前命名')
        if len(selected)>128:raise ValueError('热更程序集数量超出有界范围，需检查本次清单')
        builds={str(row['build']) for row,_,_ in selected}
        if len(builds)!=1:raise ValueError('热更程序集含混合版本来源')
        report['dataBuild']=next(iter(builds));pairs={}
        for record,name,kind in selected:
            if kind in pairs.get(name,{}):raise ValueError('probe包含重复程序集资源身份')
            package=Path(record['packageDir']).resolve();physical=(package/record['file']).resolve()
            if not package.is_relative_to(source) or not physical.is_relative_to(package):raise ValueError('清单物理资源路径越界')
            offset,size=record['offset'],record['size']
            if not isinstance(offset,int) or offset<0 or not isinstance(size,int) or size<1 or offset+size>physical.stat().st_size:
                raise ValueError('程序集资源切片范围无效')
            with physical.open('rb') as stream:stream.seek(offset);data=stream.read(size)
            if 'sliceCrc32' not in record or len(data)!=size or zlib.crc32(data)!=record['sliceCrc32']:
                raise ValueError('程序集切片size/CRC与本次probe不一致，应重新探查本客户端')
            destination=out/(name+'.'+kind+'.bytes')
            if destination.exists() and destination.read_bytes()!=data:raise ValueError('输出含其他内容，请为新快照指定独立目录')
            if not destination.exists():destination.write_bytes(data)
            row={'assembly':name,'kind':kind,'dataBuild':str(record['build']),'source':record,'output':str(destination),
              'status':'extracted','bytes':size,'sliceVerified':True}
            report['records'].append(row);pairs.setdefault(name,{})[kind]=row
        if any(set(pair)!=set(['dll','mv']) for pair in pairs.values()):raise ValueError('程序集与CPMV版本文件不成对')
        if requested and requested-set(pairs):raise ValueError('部分所选程序集不存在于该来源')
        vm=CdphVm(binary);report['nativeDecoder']={key:hex(value) for key,value in vm.descriptor.items()}
        write_report(report_path,report)
        catalogs={}
        for name,pair in sorted(pairs.items()):
            path=Path(pair['dll']['output']);metadata=decode(path,vm,emit=False);catalogs[name]=metadata
            pair['dll'].update(status='metadata-decoded',types=len(metadata['types']),methods=len(metadata['methods']))
            if not args.metadata_only:
                restored=restore(path,vm,report['dataBuild'],emit=False)
                pair['dll'].update(status=restored['status'],inspectionOutput=restored['output'],
                  methodsWithBody=restored['methodsWithBody'],uniqueBodies=restored['uniqueBodies'],
                  validatedTokenOperands=restored['validatedTokenOperands'])
            write_report(report_path,report)
            print(json.dumps({'assembly':name,'status':pair['dll']['status'],'types':len(metadata['types']),
              'methods':len(metadata['methods'])},ensure_ascii=False),flush=True)
        if args.decompile_type:
            if args.metadata_only:raise ValueError('导出C#需先恢复方法体，不能使用--metadata-only')
            tool=args.ilspy or shutil.which('ilspycmd') or Path.home()/'.dotnet/tools/ilspycmd.exe'
            if not Path(tool).is_file():raise ValueError('找不到本机ILSpy，可先保留已恢复DLL；用--ilspy指定工具')
            target_dir=out/'source';target_dir.mkdir(exist_ok=True)
            environment=os.environ.copy();environment['DOTNET_CLI_HOME']=str(repo/'work/tools/dotnet-home')
            environment['DOTNET_SKIP_FIRST_TIME_EXPERIENCE']='1'
            for full_type in args.decompile_type:
                owners=[name for name,metadata in catalogs.items() if any(
                  (row['namespace']+'.' if row['namespace'] else '')+row['name']==full_type for row in metadata['types'])]
                if len(owners)!=1:raise ValueError('完整顶层类型未找到或不唯一：'+full_type)
                owner=owners[0];dll=Path(pairs[owner]['dll']['inspectionOutput'])
                filename=re.sub(r'[^\w.+-]','_',full_type)+'.cs';target=target_dir/filename;log=target.with_suffix('.decompile.log')
                with target.open('wb') as stdout,log.open('wb') as stderr:
                    process=subprocess.run([str(tool),'-t',full_type,str(dll)],stdout=stdout,stderr=stderr,env=environment,
                      creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),timeout=180,check=False)
                text=target.read_text(encoding='utf-8-sig')
                if process.returncode or not text.strip():raise ValueError('C#导出失败：'+full_type+'；诊断 '+str(log))
                diagnostics=any(value in text for value in ['Unknown result type','Invalid comparison','Could not resolve'])
                report['decompiledTypes'].append({'type':full_type,'assembly':owner,'output':str(target),'diagnosticOutput':str(log),
                  'status':'decompiled-with-type-diagnostics' if diagnostics else 'decompiled',
                  'note':'缺少外部类型引用的表达式需对照已验证CIL；退出0不等于源码可编译'})
                write_report(report_path,report)
        report['status']='metadata-decoded' if args.metadata_only else 'restored-for-static-inspection'
    except Exception as error:
        report['issues'].append({'message':str(error),'type':type(error).__name__})
        raise
    finally:
        report['elapsedSeconds']=round(time.perf_counter()-started,3);write_report(report_path,report)
    print(json.dumps({'report':str(report_path),'status':report['status'],'elapsedSeconds':report['elapsedSeconds'],
      'assemblies':len(pairs),'codeExecuted':False,'runtimeReady':False},ensure_ascii=False))

if __name__=='__main__':
    try:main()
    except Exception as error:print(str(error),file=sys.stderr);sys.exit(1)
