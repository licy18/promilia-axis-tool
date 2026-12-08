"""Export already-decoded, same-build MMap table/VString resources."""
import argparse
import json
from pathlib import Path
from client.formats import FormatError, safe_child
from client.intake import ensure_output
from client.mmap_tables import VStrings, native_table_directories, parse_fixed_lrgb
from client.semantic import write_json, build_catalog
from client.skill_text import compile_skill_texts


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--input',type=Path,required=True)
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--language',default='chs')
    ap.add_argument('--config-table',action='append',default=[],metavar='NAME',
                    help='导出指定原始配置表，可重复；与 --text-table 一起使用时只导出所选表')
    ap.add_argument('--text-table',action='append',default=[],metavar='NAME',
                    help='导出指定原始语言表（不带 lang_），可重复')
    args = ap.parse_args()
    source, output = args.input.resolve(), args.out.resolve()
    report = json.loads((source/'report.json').read_text(encoding='utf8'))
    records = report['records']
    if len({r['build'] for r in records}) != 1:
        raise FormatError('mixed source builds')
    def one(term):
        found = [r for r in records if term in r['logicalName']]
        if len(found) != 1 or found[0].get('headerBytes') != 4120:
            raise FormatError('missing, ambiguous or obsolete decoded source')
        path = Path(found[0]['output']).resolve()
        if not path.is_relative_to(source) or path.stat().st_size != found[0]['decodedBytes']:
            raise FormatError('decoded source path/size mismatch')
        return path
    tables_path, strings_path = one('newtablemmap'), one('vstring_vstring')
    tables = tables_path.read_bytes()
    strings = VStrings(strings_path.read_bytes())
    directories = native_table_directories(tables)
    if args.language not in directories['languages']:
        raise FormatError('requested native language missing; no raw language fallback')
    config_names, text_names = set(args.config_table), set(args.text_table)
    targeted = bool(config_names or text_names)
    config, text = directories['config'], directories['languages'][args.language]
    missing_config = config_names - {entry['name'] for entry in config}
    missing_text = text_names - {entry['name'] for entry in text}
    if missing_config or missing_text:
        raise FormatError(f'所选表不在当前原始目录：配置 {sorted(missing_config)}，{args.language} {sorted(missing_text)}')
    entries = [(entry,None) for entry in config if not targeted or entry['name'] in config_names]
    entries += [(entry,args.language) for entry in text if not targeted or entry['name'] in text_names]
    ensure_output(source,output)
    results, failures = [], []
    for entry,language in entries:
        try:
            start = entry['offset']+4
            table = parse_fixed_lrgb(tables[start:start+entry['length']],strings)
            base = output/'Assets/ResourcesAssets/Config/NewTable' if language is None else output/'Assets/ResourcesLang'/language/'Table'
            target = safe_child(base,('lang_' if language else '')+entry['name']+'.json')
            table['source'] = {'build':records[0]['build'],'table':entry['name'],
                               'physicalOffset':entry['offset']+4120,'container':str(tables_path),
                               'strings':str(strings_path),'language':language,'directory':'native-table-data'}
            write_json(target,table)
            results.append({'name':entry['name'],'language':language,'rows':table['rowCount'],'output':str(target)})
        except (ValueError,OSError) as error:
            failures.append({'table':entry['name'],'error':str(error)})
    result = {'kind':'azpr-mmap-table-export','sourceReport':str(source/'report.json'),
              'build':records[0]['build'],'tables':len(results),'rows':sum(r['rows'] for r in results),
              'vStringCount':strings.count,'status':'partial' if failures else 'complete',
              'runtimeReady':False,'failures':failures,'records':results}
    result['nativeLanguages'] = {k:len(v) for k,v in directories['languages'].items()}
    result['fullContainerCoverage'] = not targeted
    if targeted:
        result['selection'] = {'config':sorted(config_names),'language':args.language,'text':sorted(text_names)}
    write_json(output/'report.json',result)
    if not failures and not targeted:
        required = {'skill','skill_level'}
        available = {entry['name'] for entry in directories['languages'][args.language]}
        if required <= available:
            write_json(output/'skill-texts.json',compile_skill_texts(output,args.language))
    write_json(output/'catalog.json',build_catalog(output,'cn-0.3.0.6-'+records[0]['build']))
    print(json.dumps({k:v for k,v in result.items() if k!='records'},ensure_ascii=False,indent=2))
    return 2 if failures else 0


if __name__ == '__main__':
    raise SystemExit(main())
